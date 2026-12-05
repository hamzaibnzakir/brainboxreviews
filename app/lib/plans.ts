// Pricing model: every feature is free. Free stores show a small
// "Powered by BrainBox Reviews" watermark on storefront widgets and emails.
// Pro removes the watermark. Keep this in sync with the App Store listing.
export const PRO_PLAN = "BrainBox Pro";
export const PRO_PRICE = 12;
export const PRO_TRIAL_DAYS = 30;

/** Review request emails per store per calendar month on the Free plan. */
export const FREE_MONTHLY_EMAILS = 10;

export type PlanName = "free" | "pro";

export const PLAN_FEATURES: Record<
  PlanName,
  { label: string; price: string; features: string[] }
> = {
  free: {
    label: "Free",
    price: "$0 forever",
    features: [
      "Every feature included",
      "Unlimited reviews and photo reviews",
      "Unlimited CSV review imports (from any review app)",
      `${FREE_MONTHLY_EMAILS} review request emails per month`,
      "Reviews widget, star badges, carousel, floating tab, all-reviews page",
      "Questions & answers, photo and video reviews",
      "Import from AliExpress, Amazon, Temu and CSV",
      "Discount rewards for reviews, merchant alerts",
      "Google rich snippets (SEO star ratings)",
      "Verified buyer badges, auto-publish rules, spam filter",
      "Merchant replies, featured reviews, CSV export",
      "Small \"Powered by BrainBox Reviews\" watermark",
    ],
  },
  pro: {
    label: "Pro",
    price: `$${PRO_PRICE}/month after a ${PRO_TRIAL_DAYS}-day free trial`,
    features: [
      "Everything in Free",
      "Unlimited review request emails and reminders",
      "No BrainBox watermark on widgets",
      "No BrainBox watermark in emails",
      "Fully white-label: your brand only",
      "Priority support",
    ],
  },
};

export function isPro(plan: string | null | undefined) {
  return plan === "pro";
}

/** Free stores always show the watermark. */
export function showWatermark(plan: string | null | undefined) {
  return !isPro(plan);
}
