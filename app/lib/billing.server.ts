import db from "../db.server";
import { ensureSettings } from "../models/shop.server";
import { PRO_PLANS } from "./plans";

type Admin = { graphql: (query: string) => Promise<Response> };

const testStores = new Map<string, boolean>();

/**
 * Whether this store's charges must be test charges. Development, staff and affiliate stores
 * can't be billed (App Store reviewers use these), real stores must be. Decided per store, so
 * one server serves both. SHOPIFY_BILLING_TEST=true forces test charges everywhere (staging).
 */
export async function testBillingFor(shop: string, admin: Admin | null | undefined) {
  if (process.env.SHOPIFY_BILLING_TEST === "true") return true;
  const cached = testStores.get(shop);
  if (cached !== undefined) return cached;
  if (!admin) return process.env.NODE_ENV !== "production";
  try {
    const res = await admin.graphql(`#graphql
      query BrainBoxShopPlan { shop { plan { partnerDevelopment publicDisplayName } } }`);
    const plan = (await res.json()).data?.shop?.plan as { partnerDevelopment?: boolean; publicDisplayName?: string } | undefined;
    if (!plan) throw new Error("no plan in response");
    const test = Boolean(plan.partnerDevelopment) || /development|staff|affiliate/i.test(plan.publicDisplayName ?? "");
    testStores.set(shop, test);
    return test;
  } catch (error) {
    console.error(`[billing] could not read the plan of ${shop}`, error);
    return process.env.NODE_ENV !== "production";
  }
}

type Billing = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  check: (opts: any) => Promise<{
    hasActivePayment: boolean;
    appSubscriptions: Array<{ id: string; name: string; trialDays?: number; test?: boolean }>;
  }>;
};

/** Ask Shopify for the real plan and cache it for webhooks and jobs. */
export async function syncPlan(shop: string, billing: Billing, isTest: boolean) {
  const { hasActivePayment, appSubscriptions } = await billing.check({
    plans: [...PRO_PLANS],
    isTest,
  });
  const plan = hasActivePayment ? "pro" : "free";
  await ensureSettings(shop);
  await db.shopSettings.update({ where: { shop }, data: { plan } });
  return { plan, subscription: appSubscriptions[0] ?? null };
}
