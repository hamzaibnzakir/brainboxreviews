import type { ActionFunctionArgs } from "react-router";
import { unauthenticated } from "../shopify.server";
import { handleWebhook } from "../lib/webhook.server";
import db from "../db.server";
import { ensureSettings } from "../models/shop.server";
import { isProPlanName } from "../lib/plans";

// Keeps the cached plan in sync when a merchant approves, cancels or lets a
// subscription lapse, including changes made outside the app.
//
// A webhook only describes ONE subscription: e.g. an old subscription being
// CANCELLED or a new one being DECLINED while another Pro subscription is
// still active. So the plan is decided from the shop's current active
// subscriptions, falling back to the payload when the API can't be reached.
export const action = ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    const sub = (payload as { app_subscription?: { name?: string; status?: string } })
      .app_subscription;
    if (!isProPlanName(sub?.name)) return;

    let plan: "pro" | "free" = sub?.status === "ACTIVE" ? "pro" : "free";
    let confirmed = false;
    try {
      const { admin } = await unauthenticated.admin(shop);
      const res = await admin.graphql(`#graphql
        query BrainBoxActiveSubscriptions {
          currentAppInstallation { activeSubscriptions { name status test } }
          shop { plan { partnerDevelopment publicDisplayName } }
        }`);
      const json = await res.json();
      const active = (json.data?.currentAppInstallation?.activeSubscriptions ?? []) as Array<{
        name: string;
        status: string;
        test: boolean;
      }>;
      // Test subscriptions only count on stores that can't be billed (development, staff).
      const shopPlan = json.data?.shop?.plan as { partnerDevelopment?: boolean; publicDisplayName?: string } | undefined;
      const testStore =
        process.env.SHOPIFY_BILLING_TEST === "true" ||
        Boolean(shopPlan?.partnerDevelopment) ||
        /development|staff|affiliate/i.test(shopPlan?.publicDisplayName ?? "");
      plan = active.some((s) => isProPlanName(s.name) && s.status === "ACTIVE" && (testStore || !s.test))
        ? "pro"
        : "free";
      confirmed = true;
    } catch (error) {
      // Expected after an uninstall: the shop's token no longer works.
      console.warn(`[subscriptions_update] could not confirm plan for ${shop}`, error);
    }

    // Don't recreate settings for a shop that uninstalled or was redacted.
    if (!confirmed) {
      await db.shopSettings.updateMany({ where: { shop }, data: { plan } });
      return;
    }

    await ensureSettings(shop);
    await db.shopSettings.update({ where: { shop }, data: { plan } });
  });
