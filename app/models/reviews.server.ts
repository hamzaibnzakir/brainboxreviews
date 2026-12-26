import type { Prisma } from "@prisma/client";
import db from "../db.server";
import { unauthenticated } from "../shopify.server";
import { containsProfanity, looksLikeSpam } from "../lib/moderation";
import { getSettings } from "./shop.server";
import { reviewScope } from "./groups.server";
import { parseAnswers } from "../lib/review-questions";

export type ReviewStatus = "pending" | "published" | "rejected";
export type SortKey = "newest" | "highest" | "lowest" | "media" | "helpful";

export const SOURCE_LABELS: Record<string, string> = {
  web: "Website",
  email: "Review request email",
  manual: "Added by merchant",
  csv: "CSV import",
  aliexpress: "AliExpress",
  amazon: "Amazon",
  temu: "Temu",
  other: "Imported",
};
export const IMPORTED_SOURCES = ["csv", "aliexpress", "amazon", "temu", "other"];

export const productGid = (id: string) =>
  id.startsWith("gid://") ? id : `gid://shopify/Product/${id}`;
export const numericId = (gid: string | number) =>
  String(gid).split("/").pop() ?? String(gid);

// ---------------------------------------------------------------------------
// Creating reviews
// ---------------------------------------------------------------------------

export interface NewReviewInput {
  shop: string;
  productId: string;
  productTitle?: string;
  productHandle?: string;
  rating: number;
  title?: string;
  body: string;
  authorName: string;
  authorEmail?: string | null;
  authorCountry?: string | null;
  customerId?: string | null;
  orderId?: string | null;
  verified?: boolean;
  source?: string;
  externalId?: string | null;
  ip?: string | null;
  locale?: string | null;
  createdAt?: Date;
  status?: ReviewStatus;
  reply?: string | null;
  /** External image/video URLs (imports). Shopify copies them into Files. */
  mediaUrls?: Array<{ url: string; type?: "image" | "video" }>;
  /** Answers to the store's custom review questions (Pro). */
  attributes?: Record<string, string | number> | null;
  skipSync?: boolean;
}

/** Decide the initial status from the shop's moderation settings. */
export async function decideStatus(
  shop: string,
  rating: number,
  text: string,
): Promise<ReviewStatus> {
  const settings = await getSettings(shop);
  if (looksLikeSpam(text)) return "pending";
  if (settings.profanityFilter && containsProfanity(text)) return "pending";
  if (settings.autoPublish && rating >= settings.autoPublishMinRating) {
    return "published";
  }
  return "pending";
}

export async function createReview(input: NewReviewInput) {
  const status =
    input.status ??
    (await decideStatus(input.shop, input.rating, `${input.title ?? ""} ${input.body}`));

  const review = await db.review.create({
    data: {
      shop: input.shop,
      productId: numericId(input.productId),
      productTitle: input.productTitle ?? "",
      productHandle: input.productHandle ?? "",
      rating: Math.min(5, Math.max(1, Math.round(input.rating))),
      title: input.title ?? "",
      body: input.body,
      authorName: input.authorName,
      authorEmail: input.authorEmail?.toLowerCase() || null,
      authorCountry: input.authorCountry ?? null,
      customerId: input.customerId ?? null,
      orderId: input.orderId ?? null,
      verified: input.verified ?? false,
      source: input.source ?? "web",
      externalId: input.externalId ?? null,
      ip: input.ip ?? null,
      locale: input.locale ?? null,
      attributes: input.attributes ? JSON.stringify(input.attributes) : null,
      status,
      reply: input.reply ?? null,
      repliedAt: input.reply ? new Date() : null,
      ...(input.createdAt ? { createdAt: input.createdAt } : {}),
      media: input.mediaUrls?.length
        ? {
            create: input.mediaUrls.slice(0, 10).map((m, position) => ({
              type: m.type ?? "image",
              sourceUrl: m.url,
              position,
            })),
          }
        : undefined,
    },
  });

  if (status === "published" && !input.skipSync) {
    await syncProductRating(input.shop, review.productId);
  }
  return review;
}

// ---------------------------------------------------------------------------
// Reading reviews (storefront)
// ---------------------------------------------------------------------------

/** One product id, or several (a product group). */
type ProductScope = string | string[] | undefined;
function productWhere(scope: ProductScope): Prisma.ReviewWhereInput {
  if (!scope || (Array.isArray(scope) && !scope.length)) return {};
  if (Array.isArray(scope)) {
    return scope.length === 1 ? { productId: numericId(scope[0]) } : { productId: { in: scope.map(numericId) } };
  }
  return { productId: numericId(scope) };
}

export async function getRatingSummary(shop: string, productId?: ProductScope) {
  const where: Prisma.ReviewWhereInput = {
    shop,
    status: "published",
    ...productWhere(productId),
  };
  const groups = await db.review.groupBy({
    by: ["rating"],
    where,
    _count: { _all: true },
  });
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  let total = 0;
  for (const g of groups) {
    distribution[g.rating] = g._count._all;
    count += g._count._all;
    total += g.rating * g._count._all;
  }
  return {
    count,
    average: count ? Math.round((total / count) * 10) / 10 : 0,
    distribution,
  };
}

function orderFor(sort: SortKey): Prisma.ReviewOrderByWithRelationInput[] {
  switch (sort) {
    case "highest":
      return [{ rating: "desc" }, { createdAt: "desc" }];
    case "lowest":
      return [{ rating: "asc" }, { createdAt: "desc" }];
    case "helpful":
      return [{ helpfulCount: "desc" }, { createdAt: "desc" }];
    default:
      return [{ featured: "desc" }, { createdAt: "desc" }];
  }
}

const READY_MEDIA = { url: { not: "" } };

export async function listPublicReviews(opts: {
  shop: string;
  productId?: ProductScope;
  page?: number;
  perPage?: number;
  sort?: SortKey;
  rating?: number;
}) {
  // Query params can be fractional, huge or Infinity; Prisma needs safe integers.
  const perPage = Math.min(50, Math.max(1, Math.floor(opts.perPage ?? 5) || 5));
  const page = Math.min(10_000, Math.max(1, Math.floor(opts.page ?? 1) || 1));
  const sort = opts.sort ?? "newest";
  const where: Prisma.ReviewWhereInput = {
    shop: opts.shop,
    status: "published",
    ...productWhere(opts.productId),
    ...(opts.rating ? { rating: opts.rating } : {}),
    ...(sort === "media" ? { media: { some: READY_MEDIA } } : {}),
  };

  const [total, rows] = await Promise.all([
    db.review.count({ where }),
    db.review.findMany({
      where,
      orderBy: orderFor(sort),
      skip: (page - 1) * perPage,
      take: perPage,
      include: { media: { where: READY_MEDIA, orderBy: { position: "asc" } } },
    }),
  ]);

  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    reviews: rows.map((r) => toPublicReview(r)),
  };
}

/** Customer photos and videos for a product, newest first (gallery strip). */
export async function listPublicMedia(shop: string, productId?: ProductScope, take = 24) {
  const rows = await db.reviewMedia.findMany({
    where: {
      ...READY_MEDIA,
      review: {
        shop,
        status: "published",
        ...productWhere(productId),
      },
    },
    orderBy: { createdAt: "desc" },
    take,
    select: { url: true, type: true, thumbnailUrl: true, reviewId: true },
  });
  return rows;
}

/** Storefront shape. Never includes where a review came from: the source stays in the admin. */
export function toPublicReview(r: Prisma.ReviewGetPayload<{ include: { media: true } }>) {
  return {
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    author: shortName(r.authorName),
    country: r.authorCountry,
    verified: r.verified,
    featured: r.featured,
    reply: r.reply,
    helpful: r.helpfulCount,
    answers: parseAnswers(r.attributes),
    productTitle: r.productTitle,
    productHandle: r.productHandle,
    createdAt: r.createdAt.toISOString(),
    media: r.media
      .filter((m) => m.url)
      .map((m) => ({ type: m.type, url: m.url, thumb: m.thumbnailUrl })),
  };
}

/** "Jane Smith" -> "Jane S." so full names are never shown publicly. */
export function shortName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] || "Anonymous";
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

// ---------------------------------------------------------------------------
// Admin changes
// ---------------------------------------------------------------------------

async function productsOf(shop: string, ids: string[]) {
  const rows = await db.review.findMany({
    where: { shop, id: { in: ids } },
    select: { productId: true },
    distinct: ["productId"],
  });
  return rows.map((r) => r.productId);
}

export async function setReviewStatus(shop: string, ids: string[], status: ReviewStatus) {
  const products = await productsOf(shop, ids);
  await db.review.updateMany({ where: { shop, id: { in: ids } }, data: { status } });
  await Promise.all(products.map((p) => syncProductRating(shop, p)));
}

export async function deleteReviews(shop: string, ids: string[]) {
  const products = await productsOf(shop, ids);
  await db.review.deleteMany({ where: { shop, id: { in: ids } } });
  await Promise.all(products.map((p) => syncProductRating(shop, p)));
}

export async function setFeatured(shop: string, ids: string[], featured: boolean) {
  await db.review.updateMany({ where: { shop, id: { in: ids } }, data: { featured } });
}

export async function setReply(shop: string, id: string, reply: string) {
  const text = reply.trim();
  await db.review.updateMany({
    where: { shop, id },
    data: { reply: text || null, repliedAt: text ? new Date() : null },
  });
}

// ---------------------------------------------------------------------------
// Product metafield sync (reviews.rating / reviews.rating_count)
// ---------------------------------------------------------------------------

/** Sync the rating metafields; products in a group (Pro) all get the group's combined rating. */
export async function syncProductRating(shop: string, productId: string) {
  const scope = await reviewScope(shop, productId);
  const summary = await getRatingSummary(shop, scope.productIds);
  for (const id of scope.productIds) await writeRatingMetafields(shop, id, summary.average, summary.count);
}

async function writeRatingMetafields(shop: string, productId: string, average: number, count: number) {
  try {
    const { admin } = await unauthenticated.admin(shop);
    const ownerId = productGid(productId);
    if (!count) {
      // A rating value must sit inside its 1.0-5.0 scale, so "0.0" is rejected.
      // With no published reviews left, remove the metafields instead.
      const res = await admin.graphql(
        `#graphql
        mutation BrainBoxClearRating($metafields: [MetafieldIdentifierInput!]!) {
          metafieldsDelete(metafields: $metafields) {
            userErrors { field message }
          }
        }`,
        {
          variables: {
            metafields: [
              { ownerId, namespace: "reviews", key: "rating" },
              { ownerId, namespace: "reviews", key: "rating_count" },
            ],
          },
        },
      );
      const json = await res.json();
      const errors = json.data?.metafieldsDelete?.userErrors ?? [];
      if (errors.length) console.warn(`[sync] ${shop} ${productId}`, errors);
      return;
    }
    const res = await admin.graphql(
      `#graphql
      mutation BrainBoxSyncRating($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          userErrors { field message }
        }
      }`,
      {
        variables: {
          metafields: [
            {
              ownerId,
              namespace: "reviews",
              key: "rating",
              type: "rating",
              value: JSON.stringify({
                value: Math.min(5, Math.max(1, average)).toFixed(1),
                scale_min: "1.0",
                scale_max: "5.0",
              }),
            },
            {
              ownerId,
              namespace: "reviews",
              key: "rating_count",
              type: "number_integer",
              value: String(count),
            },
          ],
        },
      },
    );
    const json = await res.json();
    const errors = json.data?.metafieldsSet?.userErrors ?? [];
    if (errors.length) console.warn(`[sync] ${shop} ${productId}`, errors);
  } catch (error) {
    // Never block a review on metafield sync; it is retried on the next change.
    console.error(`[sync] failed for ${shop} product ${productId}`, error);
  }
}

/** Re-sync every product that has reviews (after imports or bulk changes). */
export async function syncAllRatings(shop: string, productIds?: string[]) {
  const ids =
    productIds ??
    (
      await db.review.findMany({
        where: { shop },
        select: { productId: true },
        distinct: ["productId"],
      })
    ).map((r) => r.productId);
  for (const id of ids) await syncProductRating(shop, id);
}

// ---------------------------------------------------------------------------
// Photos and videos, stored in the shop's Shopify Files
// ---------------------------------------------------------------------------

export const MAX_MEDIA = 5;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

export function mediaKind(file: File): "image" | "video" | null {
  if (IMAGE_TYPES.includes(file.type) && file.size <= MAX_IMAGE_BYTES) return "image";
  if (VIDEO_TYPES.includes(file.type) && file.size <= MAX_VIDEO_BYTES) return "video";
  return null;
}

type Admin = Awaited<ReturnType<typeof unauthenticated.admin>>["admin"];

async function createShopifyFile(
  admin: Admin,
  originalSource: string,
  kind: "image" | "video",
) {
  const res = await admin.graphql(
    `#graphql
    mutation BrainBoxFileCreate($files: [FileCreateInput!]!) {
      fileCreate(files: $files) {
        files { id }
        userErrors { field message }
      }
    }`,
    {
      variables: {
        files: [
          {
            originalSource,
            contentType: kind === "video" ? "VIDEO" : "IMAGE",
            alt: kind === "video" ? "Customer review video" : "Customer review photo",
          },
        ],
      },
    },
  );
  const created = (await res.json()).data?.fileCreate;
  const fileId = created?.files?.[0]?.id;
  if (!fileId) throw new Error(`fileCreate failed: ${JSON.stringify(created?.userErrors)}`);
  return fileId as string;
}

/** Upload a customer's photo or video to the shop's Files; returns the File id. */
export async function uploadMedia(shop: string, file: File, kind: "image" | "video") {
  const { admin } = await unauthenticated.admin(shop);
  const filename = `review-${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;

  const stagedRes = await admin.graphql(
    `#graphql
    mutation BrainBoxStaged($input: [StagedUploadInput!]!) {
      stagedUploadsCreate(input: $input) {
        stagedTargets { url resourceUrl parameters { name value } }
        userErrors { field message }
      }
    }`,
    {
      variables: {
        input: [
          {
            filename,
            mimeType: file.type,
            resource: kind === "video" ? "VIDEO" : "IMAGE",
            httpMethod: "POST",
            fileSize: String(file.size),
          },
        ],
      },
    },
  );
  const staged = (await stagedRes.json()).data?.stagedUploadsCreate;
  const target = staged?.stagedTargets?.[0];
  if (!target?.url || !target.resourceUrl) {
    throw new Error(`Staged upload failed: ${JSON.stringify(staged?.userErrors)}`);
  }

  const form = new FormData();
  for (const p of target.parameters) form.append(p.name, p.value);
  form.append("file", file, filename);
  const upload = await fetch(target.url, { method: "POST", body: form, signal: AbortSignal.timeout(120_000) });
  if (!upload.ok) throw new Error(`Upload failed with ${upload.status}`);

  return createShopifyFile(admin, target.resourceUrl, kind);
}

/**
 * Background work for media:
 *  1. imported media (sourceUrl, no fileId) -> ask Shopify to copy it into Files
 *  2. files still processing -> fill in their CDN url when ready
 */
export async function processPendingMedia(shop: string, batch = 25) {
  const toCopy = await db.reviewMedia.findMany({
    where: { fileId: null, url: "", sourceUrl: { not: null }, review: { shop } },
    take: batch,
  });
  const toResolve = await db.reviewMedia.findMany({
    where: { url: "", fileId: { not: null }, review: { shop } },
    take: 50,
  });
  if (!toCopy.length && !toResolve.length) return;

  let admin: Admin;
  try {
    ({ admin } = await unauthenticated.admin(shop));
  } catch (error) {
    console.error(`[media] no session for ${shop}`, error);
    return;
  }

  for (const m of toCopy) {
    try {
      const fileId = await createShopifyFile(admin, m.sourceUrl!, m.type as "image" | "video");
      await db.reviewMedia.update({ where: { id: m.id }, data: { fileId } });
    } catch (error) {
      console.warn(`[media] copy failed, dropping ${m.id}`, error);
      // Never hotlink the original: storefronts only load media from Shopify's CDN,
      // which keeps the app inside its declared network access (allowed_sources = []).
      await db.reviewMedia.delete({ where: { id: m.id } });
    }
  }

  if (!toResolve.length) return;
  try {
    const res = await admin.graphql(
      `#graphql
      query BrainBoxFiles($ids: [ID!]!) {
        nodes(ids: $ids) {
          ... on MediaImage { id fileStatus image { url } }
          ... on Video {
            id fileStatus
            preview { image { url } }
            sources { url mimeType height }
          }
        }
      }`,
      { variables: { ids: toResolve.map((m) => m.fileId!) } },
    );
    type Node = {
      id?: string;
      fileStatus?: string;
      image?: { url?: string } | null;
      preview?: { image?: { url?: string } | null } | null;
      sources?: Array<{ url: string; mimeType: string; height: number }>;
    } | null;
    const data = (await res.json()).data;
    if (!Array.isArray(data?.nodes)) return; // API error or throttled: retry next run
    const nodes = data.nodes as Node[];
    // Files deleted in Shopify come back as null: drop them so they don't
    // stay "processing" forever and crowd out other work.
    const returned = new Set(nodes.map((n) => n?.id).filter(Boolean));
    const gone = toResolve.map((m) => m.fileId!).filter((id) => !returned.has(id));
    if (gone.length) await db.reviewMedia.deleteMany({ where: { fileId: { in: gone } } });
    for (const node of nodes) {
      if (!node?.id) continue;
      if (node.fileStatus === "FAILED") {
        await db.reviewMedia.deleteMany({ where: { fileId: node.id } });
        continue;
      }
      let url = node.image?.url;
      let thumbnailUrl: string | undefined;
      if (node.sources?.length) {
        const mp4 = node.sources
          .filter((s) => s.mimeType === "video/mp4")
          .sort((a, b) => Math.abs(a.height - 720) - Math.abs(b.height - 720))[0];
        url = (mp4 ?? node.sources[0]).url;
        thumbnailUrl = node.preview?.image?.url;
      }
      if (url) {
        await db.reviewMedia.updateMany({
          where: { fileId: node.id },
          data: { url, ...(thumbnailUrl ? { thumbnailUrl } : {}) },
        });
      }
    }
  } catch (error) {
    console.error(`[media] could not resolve files for ${shop}`, error);
  }
}
