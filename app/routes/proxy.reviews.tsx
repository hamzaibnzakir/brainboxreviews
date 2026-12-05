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
import { showWatermark } from "../lib/plans";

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
  const config = {
    starColor: settings.starColor,
    accentColor: settings.accentColor,
    heading: settings.widgetHeading,
    watermark: showWatermark(settings.plan),
    qaEnabled: settings.qaEnabled,
    reward: settings.rewardEnabled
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
    return Response.json({ config, summary: await getRatingSummary(shop) }, { headers: cache });
  }

  if (mode === "carousel") {
    const minRating = Math.min(5, Math.max(1, Number(url.searchParams.get("min_rating")) || 4));
    const rows = await db.review.findMany({
      where: { shop, status: "published", rating: { gte: minRating }, body: { not: "" } },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      take: Math.min(30, Number(url.searchParams.get("limit")) || 12),
      include: { media: { where: { url: { not: "" } }, orderBy: { position: "asc" } } },
    });
    return Response.json(
      {
        config,
        summary: await getRatingSummary(shop),
        reviews: rows.map((r) => toPublicReview(r, settings.showImportedLabel)),
      },
      { headers: cache },
    );
  }

  const productId = mode === "all" ? undefined : url.searchParams.get("product_id") || undefined;
  if (!productId && mode !== "all") {
    return Response.json({ error: "Missing product_id" }, { status: 400 });
  }

  const page = Number(url.searchParams.get("page")) || 1;
  const sortParam = url.searchParams.get("sort") as SortKey;
  const rating = Number(url.searchParams.get("rating")) || undefined;
  const [summary, list, gallery] = await Promise.all([
    getRatingSummary(shop, productId),
    listPublicReviews({
      shop,
      productId,
      page,
      perPage: Number(url.searchParams.get("per_page")) || settings.reviewsPerPage,
      sort: SORTS.includes(sortParam) ? sortParam : "newest",
      rating: rating && rating >= 1 && rating <= 5 ? rating : undefined,
      showSource: settings.showImportedLabel,
    }),
    page === 1 ? listPublicMedia(shop, productId) : Promise.resolve([]),
  ]);

  return Response.json({ config, summary, gallery, ...list }, { headers: cache });
};
