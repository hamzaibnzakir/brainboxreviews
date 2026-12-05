import type { ActionFunctionArgs } from "react-router";
import { authExtension, json, preflight } from "../lib/extension-api.server";
import { importFromExtension, resolveProducts } from "../models/imports.server";
import type { ImportedReview } from "../lib/importers/types";
import { clean } from "../lib/moderation";
import { rateLimited } from "../lib/rate-limit.server";

interface Body {
  pageUrl?: string;
  productId?: string;
  reviews?: ImportedReview[];
  filters?: {
    minRating?: number;
    mediaOnly?: boolean;
    withTextOnly?: boolean;
    countries?: string[];
    maxReviews?: number;
    publish?: boolean;
    /** The merchant confirmed the reviews are for the same product they sell. */
    sameProduct?: boolean;
  };
}

// POST /api/extension/import  (JSON)
export const action = async ({ request }: ActionFunctionArgs) => {
  if (request.method === "OPTIONS") return preflight(request);
  const settings = await authExtension(request);
  if (!settings) return json(request, { ok: false, error: "Invalid connection key" }, 401);
  if (rateLimited(`ext:${settings.shop}`, 30, 60 * 60 * 1000)) {
    return json(request, { ok: false, error: "Too many imports this hour. Please wait a bit." }, 429);
  }

  let body: Body;
  try {
    body = await request.json();
  } catch {
    return json(request, { ok: false, error: "Invalid JSON" }, 400);
  }
  const productId = String(body.productId ?? "").replace(/\D/g, "");
  if (!productId) return json(request, { ok: false, error: "Choose a product first" }, 400);
  if (!Array.isArray(body.reviews) || !body.reviews.length) {
    return json(request, { ok: false, error: "No reviews found on this page" }, 400);
  }

  if (body.filters?.sameProduct !== true) {
    return json(request, { ok: false, error: "Confirm the reviews are for the same product you sell" }, 400);
  }

  const products = await resolveProducts(settings.shop, [productId], []);
  const product = products.get(`id:${productId}`);
  if (!product) return json(request, { ok: false, error: "That product was not found in your store" }, 404);

  // Sanitise everything coming from the page.
  const reviews: ImportedReview[] = body.reviews.slice(0, 5000).map((r) => ({
    externalId: r.externalId ? clean(r.externalId, 100) : null,
    rating: Math.round(Number(r.rating) || 0),
    title: clean(r.title, 150) || null,
    body: clean(r.body, 5000),
    authorName: clean(r.authorName, 80) || "Customer",
    authorCountry: /^[A-Za-z]{2}$/.test(String(r.authorCountry ?? "")) ? String(r.authorCountry).toUpperCase() : null,
    createdAt: r.createdAt ? clean(r.createdAt, 40) : null,
    media: (Array.isArray(r.media) ? r.media : [])
      .filter((m) => typeof m?.url === "string" && /^https:\/\//.test(m.url))
      .slice(0, 10)
      .map((m) => ({ url: m.url.slice(0, 2000), type: m.type === "video" ? "video" : "image" })),
  }));

  const f = body.filters ?? {};
  const result = await importFromExtension({
    shop: settings.shop,
    pageUrl: clean(body.pageUrl, 2000),
    product,
    reviews,
    filters: {
      minRating: Math.min(5, Math.max(1, Number(f.minRating) || 1)),
      mediaOnly: !!f.mediaOnly,
      withTextOnly: !!f.withTextOnly,
      countries: Array.isArray(f.countries) ? f.countries.map(String).slice(0, 50) : [],
      maxReviews: Math.min(5000, Math.max(1, Number(f.maxReviews) || 5000)),
      publish: f.publish !== false,
    },
  });
  return json(request, { ok: true, product: product.title, ...result });
};

export const loader = ({ request }: { request: Request }) =>
  json(request, { error: "Method Not Allowed" }, 405);
