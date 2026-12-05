import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { parse } from "node-html-parser";
import { parseDate, type ImportedReview, type MarketplaceSource } from "./types";

// Server-side marketplace fetchers. Marketplaces change their pages often and
// block busy servers, so these are best effort: when one fails, the admin
// tells the merchant to use the BrainBox Chrome extension, which reads the
// reviews from the page in their own browser.

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export class ImportBlockedError extends Error {}

const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 8 * 1024 * 1024;

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.toLowerCase().replace(/^\[|\]$/g, "");
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (isIP(ip) === 6) {
    return (
      ip === "::" || ip === "::1" ||
      /^f[cd]/.test(ip) || // unique local fc00::/7
      /^fe[89ab]/.test(ip) || // link-local fe80::/10
      /^ff/.test(ip) || // multicast
      ip.startsWith("64:ff9b:") || // NAT64
      ip.startsWith("::ffff:") || ip.startsWith("::") // other v4-compatible forms
    );
  }
  return true;
}

/** Blocks SSRF: only http(s) on default ports, to hosts that resolve to public IPs. */
async function assertPublicUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("That doesn't look like a valid link.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only http and https links can be imported.");
  }
  if (url.username || url.password || (url.port && url.port !== "443" && url.port !== "80")) {
    throw new Error("That link can't be imported.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new Error("That link can't be imported.");
  }
  return url;
}

async function get(url: string, accept = "text/html") {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const target = await assertPublicUrl(current);
    const res = await fetch(target, {
      headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "en-US,en;q=0.9" },
      redirect: "manual", // every redirect target is checked again
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, target).toString();
      await res.body?.cancel();
      continue;
    }
    if (res.status === 403 || res.status === 429 || res.status === 503) {
      throw new ImportBlockedError(`The marketplace blocked the request (${res.status}).`);
    }
    if (!res.ok) throw new Error(`Request failed with ${res.status}`);
    return res;
  }
  throw new Error("Too many redirects.");
}

/** Reads a response body, refusing anything larger than MAX_BODY_BYTES. */
async function readText(res: Response) {
  if (Number(res.headers.get("content-length")) > MAX_BODY_BYTES) {
    await res.body?.cancel();
    throw new Error("The page is too large to import.");
  }
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error("The page is too large to import.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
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
      json = JSON.parse(await readText(res));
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
  const html = await readText(res);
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
  const html = await readText(res);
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
