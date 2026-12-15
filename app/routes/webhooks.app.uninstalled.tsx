import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhook.server";
import db from "../db.server";

export const action = ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop }) => {
    // Webhooks can arrive more than once, so every step here is idempotent.
    await db.session.deleteMany({ where: { shop } });
    await db.shopSettings.updateMany({
      where: { shop },
      data: { uninstalledAt: new Date(), plan: "free" },
    });
    await db.reviewRequest.updateMany({
      where: { shop, status: { in: ["scheduled", "sent"] } },
      data: { status: "cancelled" },
    });
    // Reviews are kept in case the merchant reinstalls. Shopify sends
    // shop/redact 48 hours after uninstall, which deletes everything.
  });
