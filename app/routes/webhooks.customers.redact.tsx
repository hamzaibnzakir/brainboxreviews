import type { ActionFunctionArgs } from "react-router";
import { unauthenticated } from "../shopify.server";
import { handleWebhook } from "../lib/webhook.server";
import db from "../db.server";
import { syncProductRating } from "../models/reviews.server";

// Mandatory privacy webhook: erase a customer's personal data.
export const action = ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    const data = payload as {
      customer?: { id?: number | string; email?: string };
      orders_to_redact?: Array<number | string>;
    };
    const email = data.customer?.email?.trim().toLowerCase();
    const customerId = data.customer?.id ? String(data.customer.id) : undefined;
    const orderIds = (data.orders_to_redact ?? []).map(String).filter(Boolean);

    const or = [
      ...(email ? [{ authorEmail: email }] : []),
      ...(customerId ? [{ customerId }] : []),
      ...(orderIds.length ? [{ orderId: { in: orderIds } }] : []),
    ];

    if (or.length) {
      const affected = await db.review.findMany({
        where: { shop, OR: or },
        select: { productId: true, media: { select: { fileId: true } } },
      });
      const fileIds = [
        ...new Set(affected.flatMap((r) => r.media.map((m) => m.fileId)).filter((id): id is string => !!id)),
      ];
      await db.review.deleteMany({ where: { shop, OR: or } }); // media and rewards cascade
      // The customer's photos and videos also live in the shop's Files.
      await deleteShopifyFiles(shop, fileIds);
      const products = [...new Set(affected.map((r) => r.productId))];
      await Promise.all(products.map((p) => syncProductRating(shop, p)));
    }
    if (email) {
      await db.question.deleteMany({ where: { shop, askerEmail: email } });
      await db.rewardCode.deleteMany({ where: { shop, email } });
    }
    const requestOr = [
      ...(email ? [{ customerEmail: email }] : []),
      ...(customerId ? [{ customerId }] : []),
      ...(orderIds.length ? [{ orderId: { in: orderIds } }] : []),
    ];
    if (requestOr.length) {
      await db.reviewRequest.deleteMany({ where: { shop, OR: requestOr } });
    }
  });

async function deleteShopifyFiles(shop: string, fileIds: string[]) {
  if (!fileIds.length) return;
  try {
    const { admin } = await unauthenticated.admin(shop);
    for (let i = 0; i < fileIds.length; i += 50) {
      const res = await admin.graphql(
        `#graphql
        mutation BrainBoxRedactFiles($fileIds: [ID!]!) {
          fileDelete(fileIds: $fileIds) { userErrors { field message } }
        }`,
        { variables: { fileIds: fileIds.slice(i, i + 50) } },
      );
      const errors = (await res.json()).data?.fileDelete?.userErrors ?? [];
      if (errors.length) console.warn(`[customers/redact] ${shop} fileDelete`, errors);
    }
  } catch (error) {
    // The shop may have uninstalled the app; shop/redact covers that case.
    console.error(`[customers/redact] could not delete files for ${shop}`, error);
  }
}
