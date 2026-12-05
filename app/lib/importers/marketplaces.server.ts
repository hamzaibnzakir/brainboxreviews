import { parse } from "node-html-parser";
import { parseDate, type ImportedReview, type MarketplaceSource } from "./types";

// Server-side marketplace fetchers. Marketplaces change their pages often and
// block busy servers, so these are best effort: when one fails, the admin
// tells the merchant to use the BrainBox Chrome extension, which reads the
// reviews from the page in their own browser.

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export class ImportBlockedError extends Error {}

async function get(url: string, accept = "text/html") {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "en-US,en;q=0.9" },
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 403 || res.status === 429 || res.status === 503) {
    throw new ImportBlockedError(`The marketplace blocked the request (${res.status}).`);
  }
  if (!res.ok) throw new Error(`Request failed with ${res.status}`);
  return res;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- AliExpress

export function aliexpressProductId(url: string) {
  return url.match(/\/item\/(?:[^/]*\/)?(\d{6,})\.html/)?.[1] ?? url.match(/productId=(\d{6,})/)?.[1] ?? null;
}

interface AliReview {
  evaluationId?: string | number;
  buyerName?: string;
  buyerEval?: number;
  buyerFeedback?: string;
  buyerTranslationFeedback?: string;
  evalDate?: string;
  images?: string[];
  buyerCountry?: string;
}

export async function fetchAliExpress(url: string, max: number): Promise<ImportedReview[]> {
  const id = aliexpressProductId(url);
  if (!id) throw new Error("Could not find the AliExpress product id in this link.");
  const out: ImportedReview[] = [];
  for (let page = 1; page <= 50 && out.length < max; page++) {
    const api = `https://feedback.aliexpress.com/pc/searchEvaluation.do?productId=${id}&lang=en_US&country=US&page=${page}&pageSize=20&filter=all&sort=complex_default`;
    const res = await get(api, "application/json");
    let json: { data?: { evaViewList?: AliReview[]; totalPage?: number } };
    try {
      json = await res.json();
    } catch {
      throw new ImportBlockedError("AliExpress returned an unexpected page (probably a captcha).");
    }
    const list = json.data?.evaViewList ?? [];
    if (!list.length) break;
    for (const r of list) {
      const text = (r.buyerTranslationFeedback || r.buyerFeedback || "").trim();
      out.push({
        externalId: r.evaluationId ? String(r.evaluationId) : null,
        rating: Math.round((Number(r.buyerEval) || 0) / 20),
        body: text,
        authorName: r.buyerName?.trim() || "AliExpress buyer",
        authorCountry: r.buyerCountry?.toUpperCase() || null,
        createdAt: parseDate(r.evalDate),
        media: (r.images ?? []).filter(Boolean).map((u) => ({
          url: u.startsWith("//") ? `https:${u}` : u,
          type: "image" as const,
        })),
      });
    }
    if (json.data?.totalPage && page >= json.data.totalPage) break;
    await sleep(800);
  }
  return out;
}

// -------------------------------------------------------------------- Amazon

export async function fetchAmazon(url: string, max: number): Promise<ImportedReview[]> {
  const res = await get(url);
  const html = await res.text();
  if (/captcha|robot check/i.test(html.slice(0, 5000)) && !html.includes('data-hook="review"')) {
    throw new ImportBlockedError("Amazon showed a captcha.");
  }
  // Amazon only shows a handful of reviews to visitors who aren't signed in;
  // the Chrome extension imports more because it runs in the merchant's browser.
  return parseAmazonReviews(html).slice(0, max);
}

export function parseAmazonReviews(html: string): ImportedReview[] {
  const root = parse(html);
  return root.querySelectorAll('[data-hook="review"]').map((el) => {
    const ratingText =
      el.querySelector('[data-hook="review-star-rating"] .a-icon-alt')?.text ??
      el.querySelector('[data-hook="cmps-review-star-rating"] .a-icon-alt')?.text ??
      "";
    const titleEl = el.querySelector('[data-hook="review-title"]');
    const titleSpans = titleEl?.querySelectorAll("span") ?? [];
    const title = (titleSpans[titleSpans.length - 1]?.text ?? titleEl?.text ?? "").trim();
    const dateText = el.querySelector('[data-hook="review-date"]')?.text ?? "";
    const country = dateText.match(/Reviewed in (?:the )?(.+?) on/i)?.[1] ?? "";
    return {
      externalId: el.getAttribute("id") ?? null,
      rating: Math.round(parseFloat(ratingText) || 0),
      title: title.replace(/^\d(\.\d)? out of 5 stars\s*/i, "") || null,
      body: (el.querySelector('[data-hook="review-body"]')?.text ?? "").trim(),
      authorName: el.querySelector(".a-profile-name")?.text.trim() || "Amazon customer",
      authorCountry: COUNTRY_NAMES[country.toLowerCase()] ?? null,
      createdAt: parseDate(dateText),
      media: el
        .querySelectorAll("img.review-image-tile, [data-hook='review-image-tile']")
        .map((img) => img.getAttribute("data-src") || img.getAttribute("src") || "")
        .filter((u) => u.startsWith("http"))
        .map((u) => ({ url: u.replace(/\._[A-Z0-9_,]+_?\./, "."), type: "image" as const })),
    };
  });
}

// ------------------------------------------------- Any page with JSON-LD reviews

/** Many stores (including other Shopify stores) publish schema.org reviews. */
export function parseJsonLdReviews(html: string): ImportedReview[] {
  const root = parse(html);
  const out: ImportedReview[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(visit);
    const n = node as Record<string, unknown>;
    const type = n["@type"];
    if (type === "Review" || (Array.isArray(type) && type.includes("Review"))) {
      const rating = n.reviewRating as Record<string, unknown> | undefined;
      const author = n.author as Record<string, unknown> | string | undefined;
      const best = Number(rating?.bestRating) || 5;
      out.push({
        rating: Math.round(((Number(rating?.ratingValue) || 0) / best) * 5),
        title: (n.name as string) || null,
        body: String(n.reviewBody ?? n.description ?? "").trim(),
        authorName: typeof author === "string" ? author : (author?.name as string) || "Customer",
        createdAt: parseDate(n.datePublished),
      });
    }
    Object.values(n).forEach(visit);
  };
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      visit(JSON.parse(s.text));
    } catch {
      /* ignore broken JSON-LD */
    }
  }
  return out;
}

export async function fetchGeneric(url: string, max: number) {
  const res = await get(url);
  const html = await res.text();
  return parseJsonLdReviews(html).slice(0, max);
}

export async function fetchMarketplace(source: MarketplaceSource, url: string, max: number) {
  switch (source) {
    case "aliexpress":
      return fetchAliExpress(url, max);
    case "amazon":
      return fetchAmazon(url, max);
    case "temu":
      throw new ImportBlockedError("Temu only allows importing through the BrainBox Chrome extension.");
    default:
      return fetchGeneric(url, max);
  }
}

const COUNTRY_NAMES: Record<string, string> = {
  "united states": "US",
  "united kingdom": "GB",
  canada: "CA",
  australia: "AU",
  germany: "DE",
  france: "FR",
  italy: "IT",
  spain: "ES",
  netherlands: "NL",
  india: "IN",
  japan: "JP",
  mexico: "MX",
  brazil: "BR",
  sweden: "SE",
  poland: "PL",
  belgium: "BE",
  "united arab emirates": "AE",
  "saudi arabia": "SA",
  singapore: "SG",
  turkey: "TR",
  egypt: "EG",
};
