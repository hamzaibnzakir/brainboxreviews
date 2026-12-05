import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { syncProductRating } from "../models/reviews.server";

// Mandatory privacy webhook: erase a customer's personal data.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload } = await authenticate.webhook(request);
  const customer = (payload as { customer?: { id?: number; email?: string } }).customer;
  const email = customer?.email?.toLowerCase();
  const customerId = customer?.id ? String(customer.id) : undefined;
  const or = [
    ...(email ? [{ authorEmail: email }] : []),
    ...(customerId ? [{ customerId }] : []),
  ];

  if (or.length) {
    const affected = await db.review.findMany({
      where: { shop, OR: or },
      select: { productId: true },
      distinct: ["productId"],
    });
    await db.review.deleteMany({ where: { shop, OR: or } });
    await Promise.all(affected.map((r) => syncProductRating(shop, r.productId)));
  }
  if (email) {
    await db.question.deleteMany({ where: { shop, askerEmail: email } });
    await db.rewardCode.deleteMany({ where: { shop, email } });
    await db.reviewRequest.deleteMany({ where: { shop, customerEmail: email } });
  }
  if (customerId) {
    await db.reviewRequest.deleteMany({ where: { shop, customerId } });
  }
  return new Response();
};
