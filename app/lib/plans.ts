// Review rewards (discount codes after a review) are switched off: Shopify App Store
// rule 1.3.1 treats them as review incentives. Data and code are kept so this can return.
export const REWARDS_ENABLED = false;

// Marketplace review imports (AliExpress, Amazon, Temu, bulk links, Chrome extension) are
// switched off: those reviews aren't tied to purchases in the merchant's store, which risks
// Shopify App Store rule 1.1.4 (factual information). CSV import of a store's own reviews
// stays on. Code and data are kept so this can return.
export const MARKETPLACE_IMPORTS_ENABLED = false;

// Pricing model: a free plan that is more generous than any competitor's, and a low-priced
// Pro plan for the features that make a store money once it grows (Google Shopping stars,
// AI, integrations, unlimited emails and imports, no watermark).
// Keep this in sync with the App Store listing and the landing page.
export const PRO_PLAN = "BrainBox Pro";
export const PRO_ANNUAL_PLAN = "BrainBox Pro Annual";
/** Every billing plan that unlocks Pro. */
export const PRO_PLANS = [PRO_PLAN, PRO_ANNUAL_PLAN] as const;
export const PRO_PRICE = 9;
/** Billed yearly: $7 a month. */
export const PRO_ANNUAL_PRICE = 84;
export const PRO_ANNUAL_MONTHLY = 7;
export const PRO_TRIAL_DAYS = 14;

/** Review request emails per store per day (UTC) on the Free plan. Extra requests wait for the next day. */
export const FREE_DAILY_EMAILS = 30;
/** Reviews per marketplace import (AliExpress, Amazon, Temu, Chrome extension) on the Free plan. */
export const FREE_IMPORT_LIMIT = 30;
/** Most reviews one marketplace import can bring in on Pro. */
export const PRO_IMPORT_LIMIT = 2000;

export type PlanName = "free" | "pro";

/** Features only Pro stores get. Used for gates in the admin and on the server. */
export const PRO_ONLY = {
  googleFeed: "Google Shopping reviews feed",
  ai: "AI review summaries and AI reply drafts",
  integrations: "Klaviyo, Shopify Flow and webhooks",
  productGroups: "Product groups",
  reviewQuestions: "Custom review questions",
} as const;
export type ProFeature = keyof typeof PRO_ONLY;

export const PLAN_FEATURES: Record<PlanName, { label: string; price: string; features: string[] }> = {
  free: {
    label: "Free",
    price: "$0 forever",
    features: [
      "Unlimited reviews, photo and video reviews",
      `${FREE_DAILY_EMAILS} review request emails a day, with reminders`,
      "Every widget: reviews, star badges, carousel, all-reviews page, floating tab, trust badge",
      "Questions & answers",
      "Unlimited CSV imports: switch from your old review app in minutes",
      ...(MARKETPLACE_IMPORTS_ENABLED ? [`Supplier review imports, ${FREE_IMPORT_LIMIT} reviews per product`] : []),
      "Google rich snippets (stars in search results)",
      "Verified buyer badges, auto-publish rules, spam filter, merchant replies",
      "Small BrainBox mark on widgets, \"Powered by BrainBox Reviews\" in emails",
    ],
  },
  pro: {
    label: "Pro",
    price: `$${PRO_PRICE}/month, or $${PRO_ANNUAL_MONTHLY}/month billed yearly`,
    features: [
      "Everything in Free, plus:",
      "Star ratings in Google Shopping ads and listings",
      "Unlimited review request emails and reminders",
      ...(MARKETPLACE_IMPORTS_ENABLED ? [`Marketplace imports up to ${PRO_IMPORT_LIMIT.toLocaleString("en-US")} reviews per product`] : []),
      "Custom review questions (fit, size, quality...)",
      "Product groups: share reviews across variants and bundles",
      "Klaviyo, Shopify Flow and webhook integrations",
      "No BrainBox watermark on widgets and emails",
      "Priority support",
    ],
  },
};

export function isProPlanName(name: string | null | undefined) {
  return (PRO_PLANS as readonly string[]).includes(name ?? "");
}

export function isPro(plan: string | null | undefined) {
  return plan === "pro";
}

/** Free stores always show the watermark. */
export function showWatermark(plan: string | null | undefined) {
  return !isPro(plan);
}

export function importLimit(plan: string | null | undefined) {
  return isPro(plan) ? PRO_IMPORT_LIMIT : FREE_IMPORT_LIMIT;
}
