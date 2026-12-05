import crypto from "node:crypto";
import db from "../db.server";
import { unauthenticated } from "../shopify.server";

// Google Merchant Center "Product reviews" feed, schema 2.3:
// https://developers.google.com/product-review-feeds/schema
// Google only accepts reviews collected for the merchant's own products, so reviews
// copied from marketplaces (AliExpress, Amazon, Temu) are left out.

const MARKETPLACE_SOURCES = ["aliexpress", "amazon", "temu"];
const MAX_REVIEWS = 20_000;
const CACHE_MS = 60 * 60 * 1000;
const cache = new Map<string, { at: number; xml: string }>();

export function newFeedToken() {
  return crypto.randomBytes(18).toString("base64url");
}

export function feedUrl(token: string) {
  return `${(process.env.SHOPIFY_APP_URL || "").replace(/\/$/, "")}/feeds/google/${token}.xml`;
}

const xml = (v: string | number) =>
  String(v)
    // Characters XML 1.0 doesn't allow at all.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

interface ProductIds {
  title: string;
  url: string | null;
  vendor: string;
  skus: string[];
  gtins: string[];
}

async function productDetails(shop: string, ids: string[]) {
  const { admin } = await unauthenticated.admin(shop);
  const out = new Map<string, ProductIds>();
  let storefront = `https://${shop}`;
  for (let i = 0; i < ids.length; i += 100) {
    const res = await admin.graphql(
      `#graphql
      query BrainBoxFeedProducts($ids: [ID!]!) {
        shop { primaryDomain { url } }
        nodes(ids: $ids) {
          ... on Product {
            id title handle vendor onlineStoreUrl
            variants(first: 50) { nodes { sku barcode } }
          }
        }
      }`,
      { variables: { ids: ids.slice(i, i + 100).map((id) => `gid://shopify/Product/${id}`) } },
    );
    const json = (await res.json()) as {
      data?: {
        shop?: { primaryDomain?: { url?: string } };
        nodes?: Array<{
          id?: string;
          title?: string;
          handle?: string;
          vendor?: string;
          onlineStoreUrl?: string | null;
          variants?: { nodes?: Array<{ sku?: string | null; barcode?: string | null }> };
        } | null>;
      };
    };
    storefront = json.data?.shop?.primaryDomain?.url || storefront;
    for (const n of json.data?.nodes ?? []) {
      if (!n?.id) continue;
      const variants = n.variants?.nodes ?? [];
      out.set(n.id.split("/").pop()!, {
        title: n.title ?? "",
        url: n.onlineStoreUrl || (n.handle ? `${storefront}/products/${n.handle}` : null),
        vendor: n.vendor ?? "",
        skus: [...new Set(variants.map((v) => (v.sku ?? "").trim()).filter(Boolean))],
        // GTINs are 8, 12, 13 or 14 digits.
        gtins: [...new Set(variants.map((v) => (v.barcode ?? "").trim()).filter((b) => /^(\d{8}|\d{12,14})$/.test(b)))],
      });
    }
  }
  return { products: out, storefront };
}

export async function buildGoogleFeed(shop: string) {
  const hit = cache.get(shop);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.xml;

  const settings = await db.shopSettings.findUnique({ where: { shop } });
  const reviews = await db.review.findMany({
    where: { shop, status: "published", source: { notIn: MARKETPLACE_SOURCES } },
    orderBy: { createdAt: "desc" },
    take: MAX_REVIEWS,
    include: { media: { where: { type: "image", url: { not: "" } }, orderBy: { position: "asc" }, take: 5 } },
  });
  const productIds = [...new Set(reviews.map((r) => r.productId))];
  const { products, storefront } = productIds.length
    ? await productDetails(shop, productIds)
    : { products: new Map<string, ProductIds>(), storefront: `https://${shop}` };

  const items: string[] = [];
  for (const r of reviews) {
    const p = products.get(r.productId);
    if (!p || !p.url) continue; // deleted or unpublished product
    const ids = [
      p.gtins.length ? `<gtins>${p.gtins.map((g) => `<gtin>${xml(g)}</gtin>`).join("")}</gtins>` : "",
      p.skus.length ? `<skus>${p.skus.map((s) => `<sku>${xml(s)}</sku>`).join("")}</skus>` : "",
      p.vendor ? `<brands><brand>${xml(p.vendor)}</brand></brands>` : "",
    ].join("");
    items.push(
      `<review>` +
        `<review_id>${xml(r.id)}</review_id>` +
        `<reviewer><name${r.authorName ? "" : ' is_anonymous="true"'}>${xml(r.authorName || "Anonymous")}</name></reviewer>` +
        `<review_timestamp>${r.createdAt.toISOString()}</review_timestamp>` +
        (r.title ? `<title>${xml(r.title)}</title>` : "") +
        `<content>${xml(r.body)}</content>` +
        `<review_url type="group">${xml(p.url)}</review_url>` +
        (r.media.length ? `<reviewer_images>${r.media.map((m) => `<reviewer_image><url>${xml(m.url)}</url></reviewer_image>`).join("")}</reviewer_images>` : "") +
        `<ratings><overall min="1" max="5">${r.rating}</overall></ratings>` +
        `<products><product>` +
        (ids ? `<product_ids>${ids}</product_ids>` : "") +
        `<product_name>${xml(p.title || r.productTitle)}</product_name>` +
        `<product_url>${xml(p.url)}</product_url>` +
        `</product></products>` +
        `<is_spam>false</is_spam>` +
        // Reviews left from our post-purchase emails are "post_fulfillment" in Google's terms.
        `<collection_method>${r.verified ? "post_fulfillment" : "unsolicited"}</collection_method>` +
        `</review>`,
    );
  }

  const out =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<feed xmlns:vc="http://www.w3.org/2007/XMLSchema-versioning" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.google.com/shopping/reviews/schema/product/2.3/product_reviews.xsd">` +
    `<version>2.3</version>` +
    `<aggregator><name>BrainBox Reviews</name></aggregator>` +
    `<publisher><name>${xml(settings?.shopName || shop)}</name><favicon>${xml(storefront)}/favicon.ico</favicon></publisher>` +
    `<reviews>${items.join("\n")}</reviews>` +
    `</feed>\n`;
  cache.set(shop, { at: Date.now(), xml: out });
  return out;
}

/** How many reviews the feed holds, for the admin page. */
export async function feedReviewCount(shop: string) {
  return db.review.count({ where: { shop, status: "published", source: { notIn: MARKETPLACE_SOURCES } } });
}
