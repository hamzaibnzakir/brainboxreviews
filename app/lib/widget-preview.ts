import type { Look } from "./looks";
import { renderBlock, type LiquidFiles } from "./theme-liquid";

/*
  The Widgets page shows the real storefront widgets (extensions/brainbox-reviews/assets) in small
  same-origin frames. This file writes the page inside a frame and answers the widgets' requests
  from data the admin page already has, so nothing is fetched and nothing is sent.
*/

export type Tone = "light" | "dark";
export type Scene = "product" | "home" | "sample";

export interface PreviewReview {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  author: string;
  country: string | null;
  verified: boolean;
  featured: boolean;
  reply: string | null;
  helpful: number;
  answers: Record<string, string | number>;
  productTitle: string;
  productHandle: string;
  createdAt: string;
  media: Array<{ type: string; url: string; thumb: string | null }>;
}
interface Summary {
  count: number;
  average: number;
  distribution: Record<number, number>;
  verifiedPercent?: number;
}
export interface PreviewFeed {
  /** True when the store has no reviews and this feed holds placeholder shapes. */
  example: boolean;
  shopName: string;
  product: { id: string; title: string; handle: string; image: string | null; price: string | null } | null;
  config: Record<string, unknown>;
  own: { summary: Summary; reviews: PreviewReview[] };
  store: { summary: Summary; best: PreviewReview[] };
  questions: Array<{ id: string; body: string; author: string; createdAt: string; answer: string | null }>;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ------------------------------------------------------------------- requests

const empty = (): Summary => ({ count: 0, average: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, verifiedPercent: 0 });

/** The same answers as app/routes/proxy.reviews.tsx and proxy.questions.tsx. */
export function answer(feed: PreviewFeed, address: string, method = "GET"): unknown {
  const url = new URL(address, "https://preview.invalid");
  if (method.toUpperCase() !== "GET") return { ok: false, error: "This is a preview, so nothing was sent." };
  const q = url.searchParams;
  const { config } = feed;
  if (url.pathname.endsWith("/questions")) {
    return { enabled: config.qaEnabled !== false, questions: feed.questions, total: feed.questions.length, page: 1, pages: 1 };
  }
  const mode = q.get("mode");
  if (mode === "summary") return { config, summary: feed.store.summary };
  if (mode === "carousel") {
    const min = Number(q.get("min_rating")) || 4;
    const reviews = feed.store.best.filter((r) => r.rating >= min && r.body).slice(0, Number(q.get("limit")) || 12);
    return { config, summary: feed.store.summary, reviews };
  }
  const rating = Number(q.get("rating")) || 0;
  const per = Number(q.get("per_page")) || 6;
  const page = Number(q.get("page")) || 1;
  const list = feed.own.reviews.filter((r) => !rating || r.rating === rating);
  const by: Record<string, (a: PreviewReview, b: PreviewReview) => number> = {
    highest: (a, b) => b.rating - a.rating,
    lowest: (a, b) => a.rating - b.rating,
    helpful: (a, b) => b.helpful - a.helpful,
  };
  const sort = q.get("sort") ?? "";
  const sorted = by[sort] ? [...list].sort(by[sort]) : sort === "media" ? list.filter((r) => r.media.length) : list;
  return {
    config,
    summary: feed.own.summary,
    gallery: page === 1 ? feed.own.reviews.flatMap((r) => r.media.map((m) => ({ type: m.type, url: m.url, thumbnailUrl: m.thumb }))).slice(0, 24) : [],
    insight: null,
    answers: [],
    reviews: sorted.slice((page - 1) * per, page * per),
    page,
    pages: Math.max(1, Math.ceil(sorted.length / per)),
    total: sorted.length,
  };
}

/** A store without reviews: what shoppers see today. */
export const emptyFeed = (feed: PreviewFeed): PreviewFeed => ({ ...feed, example: false, own: { summary: empty(), reviews: [] }, store: { summary: empty(), best: [] } });

/** Placeholder shapes for a store without reviews: lines instead of words, "Example" instead of names. */
export function exampleFeed(feed: PreviewFeed): PreviewFeed {
  const bars = (...words: number[]) => words.map((n) => "━".repeat(n)).join(" ");
  const lines = [bars(6, 3, 8, 4, 5, 7, 3), bars(4, 9, 3, 5), bars(8, 5, 3, 6, 4, 9, 2, 6, 5, 3), bars(3, 7, 5, 4, 6), bars(7, 4, 9, 3), bars(5, 5, 8, 3, 6, 4, 7)];
  const reviews = lines.map<PreviewReview>((body, i) => ({
    id: `example-${i}`, rating: 5, title: "Example", body, author: "Example", country: null, verified: false, featured: false, reply: null, helpful: 0,
    answers: {}, productTitle: "Example", productHandle: "", createdAt: "", media: [],
  }));
  const summary: Summary = { count: lines.length, average: 5, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: lines.length }, verifiedPercent: 0 };
  return { ...feed, example: true, own: { summary, reviews }, store: { summary, best: reviews } };
}
const EXAMPLE_STRINGS = { based_on_one: "Example", based_on_other: "Example", reviews_one: "Example", reviews_other: "Example", recommend: "Example", trust_verified: "Example" };

// ------------------------------------------------------------ the page itself

const PAGE_CSS = `
:root { --bg: #fff; --fg: #1b1b1b; --font: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; scrollbar-width: none; }
:root::-webkit-scrollbar { display: none; }
:root[data-tone="dark"] { --bg: #111214; --fg: #ededed; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.6 var(--font); -webkit-font-smoothing: antialiased; overflow-x: hidden; }
h1, h2, h3 { line-height: 1.2; } h2 { font-size: 26px; }
.page-width { max-width: 1160px; margin: 0 auto; padding-left: 32px; padding-right: 32px; box-sizing: border-box; }
.shop-line { display: block; height: 9px; border-radius: 9px; background: var(--fg); opacity: 0.1; }
.shop-top { display: flex; align-items: center; justify-content: space-between; padding: 16px 32px; font-weight: 650; border-bottom: 1px solid rgba(127, 127, 127, 0.18); }
.shop-top span { display: flex; gap: 18px; } .shop-top i { width: 46px; }
.shop-pdp { display: grid; grid-template-columns: 232px 1fr; gap: 28px; align-items: center; max-width: 1160px; margin: 0 auto; padding: 22px 32px 0; box-sizing: border-box; }
.shop-pic { display: block; width: 100%; height: 156px; border-radius: 10px; object-fit: cover; background: rgba(127, 127, 127, 0.14); }
.shop-pdp h1 { font-size: 28px; margin: 0 0 2px; } .shop-pdp p { margin: 4px 0 12px; font-size: 17px; }
.shop-buy { display: block; width: 150px; height: 34px; border-radius: 8px; background: var(--fg); opacity: 0.14; margin-top: 14px; }
.shop-hero { height: 150px; margin: 0; background: rgba(127, 127, 127, 0.14); display: grid; align-content: center; gap: 12px; padding: 0 32px; }
.shop-hero i:first-child { width: 38%; height: 22px; } .shop-hero i { width: 24%; }
.is-sample > .bb { padding: 14px 22px !important; }
@media (max-width: 700px) {
  .page-width { padding-left: 22px; padding-right: 22px; } .shop-top { padding: 13px 22px; } .shop-top i { width: 26px; }
  .shop-pdp { grid-template-columns: 108px 1fr; gap: 16px; padding: 18px 22px 0; } .shop-pic { height: 128px; } .shop-pdp h1 { font-size: 21px; } .shop-pdp p { margin: 2px 0 8px; font-size: 15px; } .shop-buy { width: 110px; height: 32px; margin-top: 8px; }
  .shop-hero { height: 110px; padding: 0 22px; } h2 { font-size: 22px; }
}`;

const line = (width: string) => `<i class="shop-line" style="width:${width}"></i>`;

export interface PageOptions {
  scene: Scene;
  look: Look;
  tone: Tone;
  feed: PreviewFeed;
  strings: Record<string, string>;
}
export interface ThemeFiles extends Pick<LiquidFiles, "snippets" | "asset"> {
  /** Block handle -> Liquid source. */
  blocks: Record<string, string>;
  css: string;
}

/** Used only if a block can't be rendered: the widget still shows, with every option at its default. */
const plainBlock = (kind: string, look: Look, id: string) =>
  `<div class="bb bb-widget page-width" data-bb-widget="${kind}" data-look="${look}" data-bb-api="/apps/brainbox" data-product-id="${esc(id)}"><div class="bb-mount"></div></div>`;
const KIND: Record<string, string> = { "product-reviews": "reviews", questions: "questions", "reviews-carousel": "carousel", "trust-badge": "trust" };

export function previewPage({ scene, look, tone, feed, strings }: PageOptions, files: ThemeFiles): string {
  const { product } = feed;
  const words = { ...strings, ...(feed.example ? EXAMPLE_STRINGS : {}) };
  const { count, average } = feed.own.summary;
  const globals = {
    product: product && { ...product, metafields: { reviews: { rating: { value: { rating: average ? average.toFixed(1) : null } }, rating_count: { value: count } } } },
    routes: { root_url: "/" },
    request: { locale: { iso_code: "en" }, page_type: scene === "home" ? "index" : "product" },
  };
  const block = (handle: string, settings: Record<string, unknown> = {}) => {
    try {
      // The blocks' default accent is near black, which a dark store would have to change to be seen.
      const own = { look, ...(tone === "dark" ? { accent_color: "#ffffff" } : {}), ...settings };
      const html = renderBlock(files.blocks[handle], own, globals, { ...files, strings: words });
      return html.replace(/<script src=[\s\S]*?<\/script>/g, ""); // the frame adds the script itself, once
    } catch (error) {
      console.error(`[widgets] ${handle}`, error);
      return KIND[handle] ? plainBlock(KIND[handle], look, product?.id ?? "") : "";
    }
  };

  let body = "";
  if (scene === "sample") {
    body = block("product-reviews", { per_page: 1, allow_reviews: false, show_media: false }).replace(/<h2[\s\S]*?<\/h2>/, "");
  } else {
    const top = `<header class="shop-top">${esc(feed.shopName)}<span><i class="shop-line"></i><i class="shop-line"></i><i class="shop-line"></i></span></header>`;
    if (scene === "product") {
      const pic = product?.image ? `<img class="shop-pic" src="${esc(product.image)}" alt="">` : `<span class="shop-pic"></span>`;
      const title = product ? `<h1>${esc(product.title)}</h1>` : line("40%");
      const price = product?.price ? `<p>${esc(product.price)}</p>` : "";
      body = `${top}<section class="shop-pdp">${pic}<div>${title}${block("star-rating")}${price}${line("46%")}<span class="shop-buy"></span></div></section>${block("product-reviews")}${feed.questions.length ? block("questions") : ""}`;
    } else {
      body = `${top}<section class="shop-hero">${line("38%")}${line("24%")}</section>${block("reviews-carousel")}${block("trust-badge")}`;
    }
  }
  // First on the page, so it is the list the script reads.
  const json = JSON.stringify(words).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="en" data-tone="${tone}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${PAGE_CSS}</style><style>${files.css}</style></head><body class="is-${scene}"><script type="application/json" data-bb-i18n>${json}</script>${body}</body></html>`;
}
