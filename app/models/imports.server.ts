import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { noteApp } from "./visits.server";
import db from "../db.server";
import { unauthenticated } from "../shopify.server";
import { parseReviewsCsv } from "../lib/importers/csv-formats";
import {
  applyFilters,
  detectSource,
  parseDate,
  type ImportFilters,
  type ImportedReview,
} from "../lib/importers/types";
import { fetchMarketplace, ImportBlockedError } from "../lib/importers/marketplaces.server";
import { FREE_IMPORT_LIMIT, PRO_IMPORT_LIMIT, isPro } from "../lib/plans";
import { createReview, numericId, syncAllRatings } from "./reviews.server";

export interface ProductRef {
  id: string;
  title: string;
  handle: string;
}

const MAX_PER_JOB = 2000;

function fingerprint(r: ImportedReview) {
  return crypto
    .createHash("sha1")
    .update(`${r.authorName ?? ""}|${r.rating}|${r.body.slice(0, 500)}`)
    .digest("hex")
    .slice(0, 24);
}

/** Insert imported reviews, skipping ones already imported. */
export async function saveImportedReviews(opts: {
  shop: string;
  source: string;
  reviews: ImportedReview[];
  product?: ProductRef | null; // all rows go to this product (marketplace imports)
  productsByKey?: Map<string, ProductRef>; // CSV: lookup by id or handle
  publish?: boolean;
}) {
  let imported = 0;
  let skipped = 0;
  const touched = new Set<string>();

  for (const r of opts.reviews.slice(0, 20_000)) {
    const product =
      opts.product ??
      (r.productId ? opts.productsByKey?.get(`id:${numericId(r.productId)}`) : undefined) ??
      (r.productHandle ? opts.productsByKey?.get(`handle:${r.productHandle.toLowerCase()}`) : undefined);
    if (!product) {
      skipped++;
      continue;
    }
    try {
      await createReview({
        shop: opts.shop,
        productId: product.id,
        productTitle: product.title,
        productHandle: product.handle,
        rating: r.rating,
        title: r.title ?? "",
        body: r.body || r.title || "",
        authorName: r.authorName || "Anonymous",
        authorEmail: r.authorEmail ?? null,
        authorCountry: r.authorCountry ?? null,
        source: opts.source,
        externalId: r.externalId ? String(r.externalId) : fingerprint(r),
        createdAt: parseDate(r.createdAt) ?? undefined,
        reply: r.reply ?? null,
        status: opts.publish === false ? "pending" : "published",
        mediaUrls: r.media,
        verified: false, // imported reviews are never shown as verified buyers
        skipSync: true,
      });
      imported++;
      touched.add(numericId(product.id));
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        skipped++; // already imported
      } else {
        skipped++;
        console.error(`[import] ${opts.shop} row failed`, error);
      }
    }
  }

  await syncAllRatings(opts.shop, [...touched]);
  return { imported, skipped };
}

/** Look up Shopify products by numeric id and/or handle (CSV imports). */
export async function resolveProducts(shop: string, ids: string[], handles: string[]) {
  const { admin } = await unauthenticated.admin(shop);
  const map = new Map<string, ProductRef>();
  const add = (p: { id: string; title: string; handle: string }) => {
    const ref = { id: numericId(p.id), title: p.title, handle: p.handle };
    map.set(`id:${ref.id}`, ref);
    map.set(`handle:${ref.handle.toLowerCase()}`, ref);
  };

  const uniqueIds = [...new Set(ids.map((i) => numericId(i)))];
  for (let i = 0; i < uniqueIds.length; i += 100) {
    const res = await admin.graphql(
      `#graphql
      query BrainBoxProductsById($ids: [ID!]!) {
        nodes(ids: $ids) { ... on Product { id title handle } }
      }`,
      { variables: { ids: uniqueIds.slice(i, i + 100).map((id) => `gid://shopify/Product/${id}`) } },
    );
    const nodes = ((await res.json()).data?.nodes ?? []) as Array<{ id?: string; title?: string; handle?: string } | null>;
    nodes.forEach((n) => n?.id && add(n as { id: string; title: string; handle: string }));
  }

  const uniqueHandles = [...new Set(handles.map((h) => h.toLowerCase()))].filter(
    (h) => !map.has(`handle:${h}`),
  );
  for (let i = 0; i < uniqueHandles.length; i += 40) {
    const chunk = uniqueHandles.slice(i, i + 40);
    const query = chunk.map((h) => `handle:'${h.replace(/'/g, "")}'`).join(" OR ");
    const res = await admin.graphql(
      `#graphql
      query BrainBoxProductsByHandle($query: String!) {
        products(first: 50, query: $query) { nodes { id title handle } }
      }`,
      { variables: { query } },
    );
    const nodes = ((await res.json()).data?.products?.nodes ?? []) as Array<{ id: string; title: string; handle: string }>;
    nodes.forEach(add);
  }
  return map;
}

/** Search the shop's products (import pages and the Chrome extension). */
export async function searchProducts(shop: string, q: string): Promise<Array<ProductRef & { image: string | null }>> {
  const { admin } = await unauthenticated.admin(shop);
  const res = await admin.graphql(
    `#graphql
    query BrainBoxProductSearch($query: String) {
      products(first: 20, query: $query, sortKey: TITLE) {
        nodes { id title handle featuredMedia { preview { image { url(transform: { maxWidth: 120 }) } } } }
      }
    }`,
    { variables: { query: q ? `title:*${q.replace(/[^\w\s-]/g, "")}*` : null } },
  );
  const nodes = ((await res.json()).data?.products?.nodes ?? []) as Array<{
    id: string;
    title: string;
    handle: string;
    featuredMedia?: { preview?: { image?: { url?: string } | null } | null } | null;
  }>;
  return nodes.map((n) => ({
    id: numericId(n.id),
    title: n.title,
    handle: n.handle,
    image: n.featuredMedia?.preview?.image?.url ?? null,
  }));
}

// --------------------------------------------------------------------- CSV

export async function importCsv(shop: string, text: string, options: ImportFilters & { skipUnpublished?: boolean }) {
  const parsed = parseReviewsCsv(text, { skipUnpublished: options.skipUnpublished });
  const job = await db.importJob.create({
    data: {
      shop,
      type: "csv",
      status: "running",
      options: JSON.stringify({ ...options, format: parsed.format }),
      total: parsed.rows.length + parsed.skipped,
    },
  });
  if (!parsed.rows.length) {
    await db.importJob.update({
      where: { id: job.id },
      data: { status: "failed", error: parsed.errors.join(" ") || "No reviews found", finishedAt: new Date(), skipped: parsed.skipped },
    });
    return { jobId: job.id, format: parsed.format, imported: 0, skipped: parsed.skipped, errors: parsed.errors };
  }

  try {
    const rows = applyFilters(parsed.rows, options);
    const productsByKey = await resolveProducts(
      shop,
      rows.map((r) => r.productId).filter(Boolean) as string[],
      rows.map((r) => r.productHandle).filter(Boolean) as string[],
    );
    const missing = rows.filter(
      (r) =>
        !(r.productId && productsByKey.has(`id:${numericId(r.productId)}`)) &&
        !(r.productHandle && productsByKey.has(`handle:${r.productHandle.toLowerCase()}`)),
    ).length;
    const { imported, skipped } = await saveImportedReviews({
      shop,
      source: "csv",
      reviews: rows,
      productsByKey,
      publish: options.publish,
    });
    const totalSkipped = skipped + parsed.skipped + (parsed.rows.length - rows.length);
    const errors = [...parsed.errors];
    if (missing) errors.unshift(`${missing} rows matched no product in this store (check product handles).`);
    await db.importJob.update({
      where: { id: job.id },
      data: {
        status: "done",
        imported,
        skipped: totalSkipped,
        error: errors.length ? errors.slice(0, 5).join(" ") : null,
        finishedAt: new Date(),
      },
    });
    if (imported) noteApp(shop, "import", `${imported} reviews from a CSV`);
    return { jobId: job.id, format: parsed.format, imported, skipped: totalSkipped, errors };
  } catch (error) {
    await db.importJob.update({
      where: { id: job.id },
      data: { status: "failed", error: String(error).slice(0, 500), finishedAt: new Date() },
    });
    throw error;
  }
}

// ------------------------------------------------------- Marketplace links

export async function queueLinkImport(opts: {
  shop: string;
  url: string;
  product: ProductRef;
  filters: ImportFilters;
}) {
  const source = detectSource(opts.url);
  if (!source) throw new Error("That doesn't look like a valid link.");
  return db.importJob.create({
    data: {
      shop: opts.shop,
      type: source,
      sourceUrl: opts.url,
      productId: opts.product.id,
      productTitle: opts.product.title,
      options: JSON.stringify({ ...opts.filters, handle: opts.product.handle }),
    },
  });
}

/** Runs a few queued link imports. Called by the background scheduler. */
const MARKETPLACES = ["aliexpress", "amazon", "temu", "other"];

/**
 * How many more marketplace reviews this product may get. Free stores get
 * FREE_IMPORT_LIMIT per product in total (re-importing doesn't reset it); Pro gets PRO_IMPORT_LIMIT per import.
 */
export async function marketplaceAllowance(shop: string, productId: string) {
  const settings = await db.shopSettings.findUnique({ where: { shop }, select: { plan: true } });
  if (isPro(settings?.plan)) return { allowed: PRO_IMPORT_LIMIT, pro: true };
  const existing = await db.review.count({ where: { shop, productId, source: { in: MARKETPLACES } } });
  return { allowed: Math.max(0, FREE_IMPORT_LIMIT - existing), pro: false };
}

const limitNote = (pro: boolean, cut: number) =>
  !pro && cut > 0
    ? `Free plan: ${FREE_IMPORT_LIMIT} marketplace reviews per product. ${cut} more were found; upgrade to Pro to import up to ${PRO_IMPORT_LIMIT}.`
    : null;

export async function runQueuedImports(limit = 3) {
  const jobs = await db.importJob.findMany({
    where: { status: "queued" },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let done = 0;
  for (const job of jobs) {
    const claimed = await db.importJob.updateMany({
      where: { id: job.id, status: "queued" },
      data: { status: "running" },
    });
    if (!claimed.count) continue;
    try {
      // Parsed inside the try so a bad row fails the job instead of leaving it "running".
      const options = JSON.parse(job.options) as ImportFilters & { handle?: string };
      const allowance = await marketplaceAllowance(job.shop, job.productId!);
      const wanted = Math.min(MAX_PER_JOB, options.maxReviews || MAX_PER_JOB);
      const max = Math.min(wanted, allowance.allowed);
      // Fetch extra so filters still leave enough reviews.
      const fetched = max
        ? await fetchMarketplace(job.type as never, job.sourceUrl!, Math.min(MAX_PER_JOB, Math.max(max, 10) * 3))
        : [];
      const matching = applyFilters(fetched, { ...options, maxReviews: wanted });
      const rows = matching.slice(0, max);
      const note = max === 0 && !allowance.pro
        ? `Free plan: this product already has ${FREE_IMPORT_LIMIT} marketplace reviews. Upgrade to Pro to import up to ${PRO_IMPORT_LIMIT}.`
        : limitNote(allowance.pro, matching.length - rows.length);
      const { imported, skipped } = await saveImportedReviews({
        shop: job.shop,
        source: job.type,
        reviews: rows,
        product: { id: job.productId!, title: job.productTitle ?? "", handle: options.handle ?? "" },
        publish: options.publish,
      });
      await db.importJob.update({
        where: { id: job.id },
        data: {
          status: "done",
          total: fetched.length,
          imported,
          skipped: skipped + (fetched.length - rows.length),
          error: note ?? (fetched.length ? null : "No reviews were found on that page."),
          finishedAt: new Date(),
        },
      });
      done++;
    } catch (error) {
      const blocked = error instanceof ImportBlockedError;
      await db.importJob.update({
        where: { id: job.id },
        data: {
          status: "failed",
          error: blocked
            ? `${error.message} Use the BrainBox Chrome extension to import from this page.`
            : String(error instanceof Error ? error.message : error).slice(0, 500),
          finishedAt: new Date(),
        },
      });
    }
  }
  return { ran: jobs.length, done };
}

// --------------------------------------------------------- Chrome extension

export function hashExtensionKey(key: string) {
  return crypto.createHash("sha256").update(key).digest("hex");
}

export async function createExtensionKey(shop: string) {
  const key = `bbx_${crypto.randomBytes(24).toString("base64url")}`;
  await db.shopSettings.update({
    where: { shop },
    data: { extensionKeyHash: hashExtensionKey(key), extensionKeyHint: key.slice(-4) },
  });
  return key;
}

export async function shopForExtensionKey(key: string | null | undefined) {
  if (!key || !key.startsWith("bbx_")) return null;
  const settings = await db.shopSettings.findUnique({
    where: { extensionKeyHash: hashExtensionKey(key) },
  });
  if (!settings || settings.uninstalledAt) return null;
  return settings;
}

export async function importFromExtension(opts: {
  shop: string;
  pageUrl: string;
  product: ProductRef;
  reviews: ImportedReview[];
  filters: ImportFilters;
}) {
  const source = detectSource(opts.pageUrl) ?? "other";
  const allowance = await marketplaceAllowance(opts.shop, opts.product.id);
  const matching = applyFilters(opts.reviews, opts.filters);
  const rows = matching.slice(0, allowance.allowed);
  const note = limitNote(allowance.pro, matching.length - rows.length);
  const job = await db.importJob.create({
    data: {
      shop: opts.shop,
      type: "extension",
      status: "running",
      sourceUrl: opts.pageUrl.slice(0, 2000),
      productId: opts.product.id,
      productTitle: opts.product.title,
      options: JSON.stringify({ ...opts.filters, source }),
      total: opts.reviews.length,
    },
  });
  const { imported, skipped } = await saveImportedReviews({
    shop: opts.shop,
    source,
    reviews: rows,
    product: opts.product,
    publish: opts.filters.publish,
  });
  await db.importJob.update({
    where: { id: job.id },
    data: {
      status: "done",
      imported,
      skipped: skipped + (opts.reviews.length - rows.length),
      error: note,
      finishedAt: new Date(),
    },
  });
  return { imported, skipped: skipped + (opts.reviews.length - rows.length), note };
}
