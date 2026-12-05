import db from "../db.server";
import { PRO_PLAN } from "./plans";

/** Test charges are free and required on development stores. */
export function isTestBilling() {
  if (process.env.SHOPIFY_BILLING_TEST) {
    return process.env.SHOPIFY_BILLING_TEST === "true";
  }
  return process.env.NODE_ENV !== "production";
}

type Billing = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  check: (opts: any) => Promise<{
    hasActivePayment: boolean;
    appSubscriptions: Array<{ id: string; name: string; trialDays?: number; test?: boolean }>;
  }>;
};

/** Ask Shopify for the real plan and cache it for webhooks and jobs. */
export async function syncPlan(shop: string, billing: Billing) {
  const { hasActivePayment, appSubscriptions } = await billing.check({
    plans: [PRO_PLAN] as const,
    isTest: isTestBilling(),
  });
  const plan = hasActivePayment ? "pro" : "free";
  await db.shopSettings.upsert({
    where: { shop },
    create: { shop, plan },
    update: { plan },
  });
  return { plan, subscription: appSubscriptions[0] ?? null };
}
