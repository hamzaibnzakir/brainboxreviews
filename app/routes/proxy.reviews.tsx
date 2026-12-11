import { REWARDS_ENABLED } from "../lib/plans";
import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import {
  getRatingSummary,
  listPublicMedia,
  listPublicReviews,
  toPublicReview,
  type SortKey,
} from "../models/reviews.server";
import { getSettings } from "../models/shop.server";
import { isPro, showWatermark } from "../lib/plans";
import { reviewScope } from "../models/groups.server";
import { getInsight } from "../models/insights.server";
import { parseQuestions, summarizeAnswers } from "../lib/review-questions";

const SORTS: SortKey[] = ["newest", "highest", "lowest", "media", "helpful"];

// GET /apps/brainbox/reviews?product_id=123&page=1&sort=newest&rating=5
// GET /apps/brainbox/reviews?mode=all            all-reviews page
// GET /apps/brainbox/reviews?mode=carousel       homepage carousel
// GET /apps/brainbox/reviews?mode=summary        store-wide summary (floating tab)
export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop");
  if (!shop) return Response.json({ error: "Missing shop" }, { status: 400 });

  const settings = await getSettings(shop);
  const mode = url.searchParams.get("mode");
  const pro = isPro(settings.plan);
  const questions = pro ? parseQuestions(settings.formQuestions) : [];
  const config = {
    questions,
    starColor: settings.starColor,
    accentColor: settings.accentColor,
    heading: settings.widgetHeading,
    watermark: showWatermark(settings.plan),
    qaEnabled: settings.qaEnabled,
    reward: (REWARDS_ENABLED && settings.rewardEnabled)
      ? {
          trigger: settings.rewardTrigger,
          label:
            settings.rewardType === "fixed"
              ? `${settings.rewardValue.toFixed(2)} ${settings.currencyCode}`
              : `${settings.rewardValue}%`,
        }
      : null,
  };
  const cache = { "Cache-Control": "public, max-age=30" };

  if (mode === "summary") {
    // Store-wide summary for the floating tab and the trust badge.
    const [summary, verified] = await Promise.all([
      getRatingSummary(shop),
      db.review.count({ where: { shop, status: "published", verified: true } }),
    ]);
    const verifiedPercent = summary.count ? Math.round((verified / summary.count) * 100) : 0;
    return Response.json({ config, summary: { ...summary, verifiedPercent } }, { headers: cache });
  }

  if (mode === "carousel") {
    const minRating = Math.min(5, Math.max(1, Number(url.searchParams.get("min_rating")) || 4));
    const rows = await db.review.findMany({
      where: { shop, status: "published", rating: { gte: minRating }, body: { not: "" } },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      take: Math.min(30, Math.max(1, Math.floor(Number(url.searchParams.get("limit")) || 12))),
      include: { media: { where: { url: { not: "" } }, orderBy: { position: "asc" } } },
    });
    return Response.json(
      {
        config,
        summary: await getRatingSummary(shop),
        reviews: rows.map((r) => toPublicReview(r)),
      },
      { headers: cache },
    );
  }

  const productId = mode === "all" ? undefined : url.searchParams.get("product_id") || undefined;
  if (!productId && mode !== "all") {
    return Response.json({ error: "Missing product_id" }, { status: 400 });
  }

  // Product groups (Pro) share one set of reviews across products.
  const scope = productId ? await reviewScope(shop, productId) : null;
  const ids = scope?.productIds;
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page")) || 1));
  const sortParam = url.searchParams.get("sort") as SortKey;
  const rating = Math.floor(Number(url.searchParams.get("rating"))) || undefined;
  const [summary, list, gallery, insight, answerRows] = await Promise.all([
    getRatingSummary(shop, ids),
    listPublicReviews({
      shop,
      productId: ids,
      page,
      perPage: Math.floor(Number(url.searchParams.get("per_page")) || settings.reviewsPerPage),
      sort: SORTS.includes(sortParam) ? sortParam : "newest",
      rating: rating && rating >= 1 && rating <= 5 ? rating : undefined,
    }),
    page === 1 ? listPublicMedia(shop, ids) : Promise.resolve([]),
    page === 1 && productId && pro && settings.aiSummaries ? getInsight(shop, productId) : Promise.resolve(null),
    page === 1 && ids && questions.length
      ? db.review.findMany({
          where: { shop, status: "published", productId: { in: ids }, attributes: { not: null } },
          select: { attributes: true },
          orderBy: { createdAt: "desc" },
          take: 1000,
        })
      : Promise.resolve([]),
  ]);
  const answers = answerRows.length ? summarizeAnswers(questions, answerRows.map((r) => r.attributes)) : [];

  return Response.json({ config, summary, gallery, insight, answers, ...list }, { headers: cache });
};
