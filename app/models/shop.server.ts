import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import db from "../db.server";

/**
 * Creates the store's settings row if it isn't there. Safe when several requests do it at once,
 * which is what happens the first time a merchant opens the app. (An upsert with nothing to
 * update isn't: the slower one fails on the unique key.)
 */
export async function ensureSettings(shop: string) {
  await db.shopSettings.createMany({ data: [{ shop }], skipDuplicates: true });
}

export async function getSettings(shop: string) {
  const found = await db.shopSettings.findUnique({ where: { shop } });
  if (found) return found;
  await ensureSettings(shop);
  return db.shopSettings.findUniqueOrThrow({ where: { shop } });
}

export function monthKey(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

/** UTC day, e.g. "2026-12-05". Stored in ShopSettings.emailMonthKey for the Free plan's daily email count. */
export function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

/** Start of the next UTC day, when a store's daily email allowance resets. */
export function nextDayStart(date = new Date()) {
  const d = new Date(date);
  d.setUTCHours(24, 0, 0, 0);
  return d;
}

/**
 * Runs after every OAuth (install and re-auth). Must be idempotent.
 * - stores the shop's name and email
 * - enables Shopify's standard `reviews.rating` / `reviews.rating_count`
 *   product metafields, which most themes (including Dawn) already use to show
 *   stars on collection pages and which Google reads for rich results.
 */
export async function onShopInstalled(shop: string, admin: AdminApiContext) {
  await ensureSettings(shop);
  await db.shopSettings.update({ where: { shop }, data: { uninstalledAt: null } });

  try {
    const res = await admin.graphql(`#graphql
      query BrainBoxShopInfo { shop { name contactEmail currencyCode } }`);
    const json = await res.json();
    const info = json.data?.shop;
    if (info) {
      await db.shopSettings.update({
        where: { shop },
        data: {
          shopName: info.name,
          shopEmail: info.contactEmail,
          currencyCode: info.currencyCode,
        },
      });
    }
  } catch (error) {
    console.error(`[install] could not read shop info for ${shop}`, error);
  }

  for (const key of ["rating", "rating_count"]) {
    try {
      const res = await admin.graphql(
        `#graphql
        mutation BrainBoxEnableStandard($key: String!) {
          standardMetafieldDefinitionEnable(
            ownerType: PRODUCT
            namespace: "reviews"
            key: $key
            access: { storefront: PUBLIC_READ }
          ) {
            createdDefinition { id }
            userErrors { code message }
          }
        }`,
        { variables: { key } },
      );
      const json = await res.json();
      const errors =
        json.data?.standardMetafieldDefinitionEnable?.userErrors ?? [];
      // TAKEN means it is already enabled, which is fine.
      const real = errors.filter(
        (e: { code?: string | null }) => e.code !== "TAKEN",
      );
      if (real.length) console.warn(`[install] reviews.${key}:`, real);
    } catch (error) {
      console.error(`[install] could not enable reviews.${key}`, error);
    }
  }
}
