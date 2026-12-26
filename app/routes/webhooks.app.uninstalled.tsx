import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhook.server";
import db from "../db.server";
import { noteApp } from "../models/visits.server";

export const action = ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, triggeredAt }) => {
    // Webhooks can arrive more than once, so every step here is idempotent. A late one, from before
    // the merchant installed the app again, must not switch off the new installation.
    const settings = await db.shopSettings.findUnique({ where: { shop }, select: { installedAt: true, uninstalledAt: true } });
    if (triggeredAt && settings && settings.installedAt > triggeredAt) {
      console.warn(`[webhook] app/uninstalled ${shop} ignored: the app was installed again after it`);
      return;
    }
    await db.session.deleteMany({ where: { shop } });
    await db.shopSettings.updateMany({
      where: { shop },
      data: { uninstalledAt: new Date(), plan: "free" },
    });
    if (settings && !settings.uninstalledAt) noteApp(shop, "uninstalled");
    await db.reviewRequest.updateMany({
      where: { shop, status: { in: ["scheduled", "sent"] } },
      data: { status: "cancelled" },
    });
    // Reviews are kept in case the merchant reinstalls. Shopify sends
    // shop/redact 48 hours after uninstall, which deletes everything.
  });
