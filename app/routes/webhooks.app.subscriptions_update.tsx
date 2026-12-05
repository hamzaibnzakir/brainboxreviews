import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { isProPlanName } from "../lib/plans";

// Keeps the cached plan in sync when a merchant approves, cancels or lets a
// subscription lapse, including changes made outside the app.
//
// A webhook only describes ONE subscription: e.g. an old subscription being
// CANCELLED or a new one being DECLINED while another Pro subscription is
// still active. So the plan is decided from the shop's current active
// subscriptions, falling back to the payload when the API can't be reached.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload, admin } = await authenticate.webhook(request);
  const sub = (payload as { app_subscription?: { name?: string; status?: string } })
    .app_subscription;
  if (!isProPlanName(sub?.name)) return new Response();

  let plan: "pro" | "free" = sub?.status === "ACTIVE" ? "pro" : "free";
  if (admin) {
    try {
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
    } catch (error) {
      console.error(`[subscriptions_update] could not confirm plan for ${shop}`, error);
    }
  }

  await db.shopSettings.upsert({
    where: { shop },
    create: { shop, plan },
    update: { plan },
  });
  return new Response();
};
