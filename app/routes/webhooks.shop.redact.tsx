import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhook.server";
import { withTimeout } from "../lib/timeout";
import { unauthenticated } from "../shopify.server";
import db from "../db.server";
import { forgetStore } from "../models/visits.server";

const TWO_DAYS = 48 * 60 * 60 * 1000;

/**
 * Shopify sends this 48 hours after an uninstall, also when the merchant came back in the meantime.
 * Then these are the reviews of a store that uses the app, and they must stay. Whether the app is
 * installed isn't taken from our own notes alone: the uninstall webhook may never have reached us.
 */
async function isInstalled(shop: string, triggeredAt: Date | null) {
  const settings = await db.shopSettings.findUnique({ where: { shop }, select: { installedAt: true, uninstalledAt: true } });
  if (!settings || settings.uninstalledAt) return false;
  try {
    const answer = unauthenticated
      .admin(shop)
      .then(({ admin }) => admin.graphql(`#graphql\n query BrainBoxStillInstalled { shop { id } }`))
      .then((res) => res.json());
    if ((await withTimeout(answer, 10_000, "installed check")).data?.shop?.id) return true;
  } catch {
    // Refused (uninstalled), or Shopify can't be reached. The dates below decide which is likelier.
  }
  const uninstalled = (triggeredAt?.getTime() ?? Date.now()) - TWO_DAYS;
  // Authorised after that uninstall, so it should have worked. Fail, and Shopify asks again later.
  if (settings.installedAt.getTime() > uninstalled) throw new Error("can't tell whether the app is installed");
  return false;
}

// Mandatory privacy webhook: delete all shop data.
export const action = ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, triggeredAt }) => {
    if (await isInstalled(shop, triggeredAt)) {
      console.warn(`[webhook] shop/redact ${shop} ignored: the app is installed`);
      return;
    }
    await db.$transaction([
      db.review.deleteMany({ where: { shop } }), // media and rewards cascade
      db.question.deleteMany({ where: { shop } }),
      db.rewardCode.deleteMany({ where: { shop } }),
      db.importJob.deleteMany({ where: { shop } }),
      db.reviewRequest.deleteMany({ where: { shop } }),
      db.productGroup.deleteMany({ where: { shop } }),
      db.productInsight.deleteMany({ where: { shop } }),
      db.emailOptOut.deleteMany({ where: { shop } }),
      db.shopSettings.deleteMany({ where: { shop } }),
      db.session.deleteMany({ where: { shop } }),
    ]);
    await forgetStore(shop);
  });
