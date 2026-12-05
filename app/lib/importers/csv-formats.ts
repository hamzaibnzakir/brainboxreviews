import { parseCsv } from "../csv";
import { parseDate, type ImportedReview } from "./types";

// Maps the column names used by popular review apps to our fields, so a
// merchant can upload an export from Judge.me, Loox, Yotpo, Stamped, Ali
// Reviews, Opinew, Shopify Product Reviews, or our own template unchanged.
const ALIASES: Record<keyof ImportedReview | "status", string[]> = {
  externalId: ["id", "review_id", "reviewid", "external_id"],
  rating: ["rating", "review_score", "score", "stars", "star", "star_rating", "review_rating"],
  title: ["title", "review_title", "headline", "subject"],
  body: ["body", "review", "review_content", "content", "review_body", "text", "comment", "review_text", "message"],
  authorName: ["reviewer_name", "author", "name", "nickname", "display_name", "full_name", "customer_name", "reviewer", "user_name", "author_name"],
  authorEmail: ["reviewer_email", "email", "author_email", "customer_email", "user_email"],
  authorCountry: ["country", "country_code", "location", "reviewer_country", "buyer_country"],
  createdAt: ["review_date", "date", "created_at", "createdat", "date_created", "published_at", "submitted_at", "time"],
  media: ["picture_urls", "photo_urls", "photos", "images", "image_urls", "img", "pictures", "media", "image", "photo", "video_url", "video_urls"],
  reply: ["reply", "merchant_reply", "response", "store_reply", "comment_reply", "reply_content"],
  productId: ["product_id", "productid", "shopify_product_id"],
  productHandle: ["product_handle", "handle", "producthandle"],
  productTitle: ["product_title", "product_name", "product"],
  status: ["status", "published", "curated", "state"],
};

const norm = (h: string) => h.trim().toLowerCase().replace(/[\s.-]+/g, "_");

export function detectFormat(headers: string[]) {
  const h = headers.map(norm);
  if (h.includes("curated") && h.includes("picture_urls")) return "Judge.me";
  if (h.includes("verified_purchase") && h.includes("nickname")) return "Loox";
  if (h.includes("review_score") && h.includes("review_content")) return "Yotpo";
  if (h.includes("producthandle") || (h.includes("productid") && h.includes("author"))) return "Stamped";
  return "Generic";
}

function countryCode(value: string) {
  const v = value.trim();
  if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase();
  return null; // free-text locations ("Paris, France") are not mapped
}

function splitMedia(value: string) {
  return value
    .split(/[,\s|;]+/)
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u))
    .map((url) => ({
      url,
      type: (/\.(mp4|mov|webm)(\?|$)/i.test(url) ? "video" : "image") as "image" | "video",
    }));
}

function parseRating(value: string) {
  const n = parseFloat(value);
  if (isNaN(n)) return 0;
  if (n > 5 && n <= 100) return Math.round(n / 20); // some exports use 0-100
  return Math.round(n);
}

export interface CsvParseResult {
  format: string;
  rows: ImportedReview[];
  skipped: number;
  errors: string[];
  hiddenInSource: number;
}

export function parseReviewsCsv(text: string, opts: { skipUnpublished?: boolean } = {}): CsvParseResult {
  const table = parseCsv(text);
  if (table.length < 2) return { format: "Unknown", rows: [], skipped: 0, errors: ["The file has no rows"], hiddenInSource: 0 };
  const headers = table[0].map(norm);
  const format = detectFormat(table[0]);

  const col: Partial<Record<keyof typeof ALIASES, number>> = {};
  for (const [field, names] of Object.entries(ALIASES) as Array<[keyof typeof ALIASES, string[]]>) {
    const idx = names.map((n) => headers.indexOf(n)).find((i) => i >= 0);
    if (idx !== undefined) col[field] = idx;
  }

  const errors: string[] = [];
  if (col.rating === undefined) errors.push("No rating column found (expected e.g. 'rating').");
  if (col.body === undefined) errors.push("No review text column found (expected e.g. 'body').");
  if (col.productId === undefined && col.productHandle === undefined) {
    errors.push("No product column found (expected 'product_handle' or 'product_id').");
  }
  if (errors.length) return { format, rows: [], skipped: table.length - 1, errors, hiddenInSource: 0 };

  const get = (row: string[], f: keyof typeof ALIASES) =>
    col[f] === undefined ? "" : (row[col[f]!] ?? "").trim();

  const rows: ImportedReview[] = [];
  let skipped = 0;
  let hiddenInSource = 0;
  table.slice(1).forEach((row, i) => {
    const rating = parseRating(get(row, "rating"));
    const body = get(row, "body");
    const status = get(row, "status").toLowerCase();
    if (opts.skipUnpublished && ["false", "0", "no", "unpublished", "hidden", "rejected", "archived"].includes(status)) {
      hiddenInSource++;
      return;
    }
    if (rating < 1 || rating > 5 || (!body && !get(row, "title"))) {
      skipped++;
      if (errors.length < 20) errors.push(`Row ${i + 2}: missing rating or text`);
      return;
    }
    const productId = get(row, "productId").replace(/\D/g, "") || null;
    const productHandle = get(row, "productHandle") || null;
    if (!productId && !productHandle) {
      skipped++;
      if (errors.length < 20) errors.push(`Row ${i + 2}: missing product`);
      return;
    }
    const created = parseDate(get(row, "createdAt"));
    rows.push({
      externalId: get(row, "externalId") || null,
      rating,
      title: get(row, "title").slice(0, 150) || null,
      body: (body || get(row, "title")).slice(0, 5000),
      authorName: get(row, "authorName").slice(0, 80) || "Anonymous",
      authorEmail: get(row, "authorEmail").toLowerCase() || null,
      authorCountry: countryCode(get(row, "authorCountry")),
      createdAt: created,
      media: splitMedia(get(row, "media")),
      reply: get(row, "reply") || null,
      productId,
      productHandle,
      productTitle: get(row, "productTitle") || null,
    });
  });
  return { format, rows, skipped, errors, hiddenInSource };
}

export const CSV_TEMPLATE_HEADERS = [
  "product_handle",
  "product_id",
  "rating",
  "title",
  "body",
  "reviewer_name",
  "reviewer_email",
  "review_date",
  "country",
  "picture_urls",
  "reply",
];
