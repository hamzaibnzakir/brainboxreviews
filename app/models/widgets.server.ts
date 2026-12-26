import db from "../db.server";
import type { authenticate } from "../shopify.server";
import { isLook, type Look } from "../lib/looks";
import { isPro, showWatermark } from "../lib/plans";
import { parseQuestions } from "../lib/review-questions";
import type { PreviewFeed } from "../lib/widget-preview";
import locale from "../../extensions/brainbox-reviews/locales/en.default.json";
import { reviewScope } from "./groups.server";
import { listPublicQuestions } from "./questions.server";
import { getRatingSummary, listPublicReviews, productGid, toPublicReview } from "./reviews.server";
import type { getSettings } from "./shop.server";

type Admin = Awaited<ReturnType<typeof authenticate.admin>>["admin"];

// ---------------------------------------------------------------------------
// The look, kept in an app-data metafield: owned by this app's installation, hidden from the
// merchant's admin, writable only by this app, no access scope needed. The theme blocks read it
// as app.metafields.brainbox.look.
// ---------------------------------------------------------------------------

const LOOK = { namespace: "brainbox", key: "look" };

/** `look` is null until the merchant picks one. `ok` is false when Shopify couldn't be asked. */
export async function readLook(admin: Admin): Promise<{ ok: boolean; installationId: string | null; look: Look | null }> {
  try {
    const res = await admin.graphql(
      `#graphql
      query BrainBoxLook($namespace: String!, $key: String!) {
        currentAppInstallation {
          id
          metafield(namespace: $namespace, key: $key) { value }
        }
      }`,
      { variables: LOOK },
    );
    const install = (await res.json()).data?.currentAppInstallation;
    if (!install?.id) return { ok: false, installationId: null, look: null };
    const value = install.metafield?.value;
    return { ok: true, installationId: install.id, look: isLook(value) ? value : null };
  } catch (error) {
    console.error("[look] could not read", error);
    return { ok: false, installationId: null, look: null };
  }
}

/** Saves the look for every block set to "Same as the BrainBox app". */
export async function saveLook(admin: Admin, look: unknown): Promise<{ ok: boolean; message?: string }> {
  if (!isLook(look)) return { ok: false, message: "That look doesn't exist. Pick one of the four." };
  const failed = "Shopify didn't save the look. Your store hasn't changed. Try again.";
  const { installationId } = await readLook(admin);
  if (!installationId) return { ok: false, message: failed };
  try {
    const res = await admin.graphql(
      `#graphql
      mutation BrainBoxSaveLook($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields { value }
          userErrors { field message code }
        }
      }`,
      { variables: { metafields: [{ ownerId: installationId, ...LOOK, type: "single_line_text_field", value: look }] } },
    );
    const result = (await res.json()).data?.metafieldsSet;
    if (result?.metafields?.[0]?.value === look && !result.userErrors?.length) return { ok: true };
    console.warn("[look] not saved", result?.userErrors);
  } catch (error) {
    console.error("[look] could not save", error);
  }
  return { ok: false, message: failed };
}

// ---------------------------------------------------------------------------
// What the preview shows
// ---------------------------------------------------------------------------

/** The storefront's English texts. The preview stays in the admin's language. */
export const previewStrings: Record<string, string> = locale.brainbox;

interface ProductNode {
  id: string;
  title: string;
  handle: string;
  featuredMedia: { preview: { image: { url: string } | null } | null } | null;
  priceRangeV2: { minVariantPrice: { amount: string; currencyCode: string } };
}

/** The product the preview is about: the given one, or the store's latest when there are no reviews. */
async function previewProduct(admin: Admin, id: string | null): Promise<PreviewFeed["product"]> {
  try {
    const res = await admin.graphql(
      `#graphql
      query BrainBoxPreviewProduct($id: ID!, $byId: Boolean!) {
        product(id: $id) @include(if: $byId) { ...PreviewProduct }
        products(first: 1, query: "status:active", sortKey: UPDATED_AT, reverse: true) @skip(if: $byId) { nodes { ...PreviewProduct } }
      }
      fragment PreviewProduct on Product {
        id
        title
        handle
        featuredMedia { preview { image { url(transform: { maxWidth: 720 }) } } }
        priceRangeV2 { minVariantPrice { amount currencyCode } }
      }`,
      { variables: { id: productGid(id ?? "0"), byId: Boolean(id) } },
    );
    const data = (await res.json()).data as { product?: ProductNode | null; products?: { nodes: ProductNode[] } } | undefined;
    const p = data?.product ?? data?.products?.nodes[0];
    if (!p) return null;
    const { amount, currencyCode } = p.priceRangeV2.minVariantPrice;
    return {
      id: p.id.split("/").pop()!,
      title: p.title,
      handle: p.handle,
      image: p.featuredMedia?.preview?.image?.url ?? null,
      price: new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).format(Number(amount)),
    };
  } catch (error) {
    console.error("[widgets] could not read a product", error);
    return null;
  }
}

/** The store's own published reviews, in the shape the storefront gets them. */
export async function previewFeed(shop: string, admin: Admin, settings: Awaited<ReturnType<typeof getSettings>>): Promise<PreviewFeed> {
  const [most] = await db.review.groupBy({
    by: ["productId"],
    where: { shop, status: "published" },
    _count: { productId: true },
    orderBy: { _count: { productId: "desc" } },
    take: 1,
  });
  const id = most?.productId ?? null;
  const ids = id ? (await reviewScope(shop, id)).productIds : undefined;
  const [product, own, list, store, verified, best, questions] = await Promise.all([
    previewProduct(admin, id),
    getRatingSummary(shop, ids),
    ids ? listPublicReviews({ shop, productId: ids, perPage: 48 }) : null,
    getRatingSummary(shop),
    db.review.count({ where: { shop, status: "published", verified: true } }),
    db.review.findMany({
      where: { shop, status: "published", rating: { gte: 4 }, body: { not: "" } },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      take: 12,
      include: { media: { where: { url: { not: "" } }, orderBy: { position: "asc" } } },
    }),
    id && settings.qaEnabled ? listPublicQuestions({ shop, productId: id, perPage: 3 }) : null,
  ]);
  const first = list?.reviews[0];
  return {
    example: false,
    shopName: settings.shopName ?? shop.replace(".myshopify.com", ""),
    // The product can be gone from the store while its reviews are still here.
    product: product ?? (id && first ? { id, title: first.productTitle, handle: first.productHandle, image: null, price: null } : null),
    config: {
      questions: isPro(settings.plan) ? parseQuestions(settings.formQuestions) : [],
      watermark: showWatermark(settings.plan),
      qaEnabled: settings.qaEnabled,
      reward: null,
    },
    own: { summary: own, reviews: list?.reviews ?? [] },
    store: { summary: { ...store, verifiedPercent: store.count ? Math.round((verified / store.count) * 100) : 0 }, best: best.map((r) => toPublicReview(r)) },
    questions: questions?.questions ?? [],
  };
}
