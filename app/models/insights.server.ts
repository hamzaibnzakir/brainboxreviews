import db from "../db.server";
import { aiConfigured, summarizeReviews } from "../lib/ai.server";
import { reviewScope } from "./groups.server";

// "Customers say" AI summaries (Pro). Generated in the background, cached per product
// (or per product group), and refreshed when enough new reviews arrive.

const MIN_REVIEWS = 3;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** True when the cached summary is missing or out of date for this many reviews. */
function stale(insight: { reviewCount: number; generatedAt: Date } | null, count: number) {
  if (!insight) return true;
  const grown = count - insight.reviewCount;
  if (grown >= Math.max(3, Math.ceil(insight.reviewCount * 0.1))) return true;
  if (count < insight.reviewCount) return true; // reviews were removed
  return Date.now() - insight.generatedAt.getTime() > MAX_AGE_MS && grown > 0;
}

/** The summary to show on the storefront, or null. Never generates (that's the background job's work). */
export async function getInsight(shop: string, productId: string) {
  const scope = await reviewScope(shop, productId);
  const row = await db.productInsight.findUnique({ where: { shop_productId: { shop, productId: scope.key } } });
  if (!row) return null;
  let highlights: string[] = [];
  try {
    highlights = JSON.parse(row.highlights) as string[];
  } catch {
    highlights = [];
  }
  return { summary: row.summary, highlights, reviewCount: row.reviewCount };
}

/** Generate or refresh one product's summary. Returns true when a new one was written. */
export async function refreshInsight(shop: string, productId: string, title = "") {
  const scope = await reviewScope(shop, productId);
  const where = { shop, status: "published", productId: { in: scope.productIds }, body: { not: "" } };
  const count = await db.review.count({ where });
  const existing = await db.productInsight.findUnique({ where: { shop_productId: { shop, productId: scope.key } } });

  if (count < MIN_REVIEWS) {
    if (existing) await db.productInsight.delete({ where: { shop_productId: { shop, productId: scope.key } } });
    return false;
  }
  if (!stale(existing, count)) return false;

  // A balanced sample: newest reviews plus the most helpful ones.
  const [recent, helpful] = await Promise.all([
    db.review.findMany({ where, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, rating: true, title: true, body: true, productTitle: true } }),
    db.review.findMany({ where, orderBy: { helpfulCount: "desc" }, take: 50, select: { id: true, rating: true, title: true, body: true, productTitle: true } }),
  ]);
  const seen = new Set<string>();
  const sample = [...recent, ...helpful].filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
  const result = await summarizeReviews(scope.group?.name || title || sample[0]?.productTitle || "", sample);
  if (!result) return false;

  const data = { summary: result.summary, highlights: JSON.stringify(result.highlights), reviewCount: count, generatedAt: new Date() };
  await db.productInsight.upsert({
    where: { shop_productId: { shop, productId: scope.key } },
    create: { shop, productId: scope.key, ...data },
    update: data,
  });
  return true;
}

/**
 * Background job: refresh summaries for Pro shops with AI summaries on. Works through the
 * products with the most reviews first and stops after `limit` AI calls per run.
 */
export async function processInsights(limit = 5) {
  if (!aiConfigured()) return { generated: 0 };
  const shops = await db.shopSettings.findMany({
    where: { plan: "pro", aiSummaries: true, uninstalledAt: null },
    select: { shop: true },
  });
  let generated = 0;
  let checked = 0;
  for (const { shop } of shops) {
    const products = await db.review.groupBy({
      by: ["productId"],
      where: { shop, status: "published", body: { not: "" } },
      _count: { _all: true },
      orderBy: { _count: { productId: "desc" } },
      take: 200,
    });
    const insights = new Map(
      (await db.productInsight.findMany({ where: { shop }, select: { productId: true, reviewCount: true, generatedAt: true } })).map(
        (i) => [i.productId, i],
      ),
    );
    const doneKeys = new Set<string>();
    for (const p of products) {
      if (p._count._all < MIN_REVIEWS) break;
      // Cheap pre-check before resolving groups: skip products whose own summary is fresh.
      const own = insights.get(p.productId);
      if (own && !stale(own, p._count._all)) continue;
      const scope = await reviewScope(shop, p.productId);
      if (doneKeys.has(scope.key)) continue;
      doneKeys.add(scope.key);
      if (++checked > limit * 4) return { generated };
      if (await refreshInsight(shop, p.productId)) generated++;
      if (generated >= limit) return { generated };
    }
  }
  return { generated };
}
