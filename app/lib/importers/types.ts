/** A review in a source-neutral shape, as produced by every importer. */
export interface ImportedReview {
  externalId?: string | null;
  rating: number; // 1-5
  title?: string | null;
  body: string;
  authorName?: string | null;
  authorEmail?: string | null;
  authorCountry?: string | null;
  createdAt?: string | Date | null;
  media?: Array<{ url: string; type?: "image" | "video" }>;
  reply?: string | null;
  // CSV only: which Shopify product the row belongs to
  productId?: string | null;
  productHandle?: string | null;
  productTitle?: string | null;
}

export interface ImportFilters {
  minRating?: number; // keep reviews with rating >= minRating
  mediaOnly?: boolean; // keep only reviews with photos/videos
  withTextOnly?: boolean; // skip star-only reviews
  countries?: string[]; // ISO codes to keep, e.g. ["US","GB"]
  maxReviews?: number;
  publish?: boolean; // publish right away (default true)
}

export type MarketplaceSource = "aliexpress" | "amazon" | "temu" | "other";

export function detectSource(url: string): MarketplaceSource | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (/(^|\.)aliexpress\.[a-z.]+$/.test(host)) return "aliexpress";
  if (/(^|\.)amazon\.[a-z.]+$/.test(host) || host === "amzn.to" || host === "a.co") return "amazon";
  if (/(^|\.)temu\.com$/.test(host)) return "temu";
  return "other";
}

export function applyFilters(reviews: ImportedReview[], f: ImportFilters) {
  const countries = (f.countries ?? []).map((c) => c.toUpperCase()).filter(Boolean);
  const out = reviews.filter((r) => {
    if (!(r.rating >= 1 && r.rating <= 5)) return false;
    if (f.minRating && r.rating < f.minRating) return false;
    if (f.mediaOnly && !r.media?.length) return false;
    if (f.withTextOnly && !r.body?.trim()) return false;
    if (countries.length && (!r.authorCountry || !countries.includes(r.authorCountry.toUpperCase()))) {
      return false;
    }
    return true;
  });
  return f.maxReviews ? out.slice(0, f.maxReviews) : out;
}

export function parseDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const s = String(value).trim();
  if (/^\d{10,13}$/.test(s)) {
    const d = new Date(Number(s.length === 10 ? Number(s) * 1000 : s));
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s.replace(/^Reviewed in .*? on /i, ""));
  if (isNaN(d.getTime())) return null;
  if (d.getTime() > Date.now() + 86_400_000) return null; // no future dates
  return d;
}
