// The "Write a review" page that emails link to, as pure functions (the design preview and the
// tests call them too). Shopify renders what comes out as Liquid inside the merchant's own theme.
//
// The form is the storefront widget's own (extensions/brainbox-reviews/assets/bb-write.*). A proxied
// page can't know the address of extension files, so the page carries their contents inline. That
// keeps one form to look after, and the page needs nothing but itself.

import { contrast, escapeHtml, hexColor, readableOn } from "./email-html";
import type { ReviewQuestion } from "./review-questions";

/** Liquid would evaluate {{ }} and {% %} in user data, so neutralise braces too. */
export const safe = (value: string) =>
  escapeHtml(value).replace(/\{/g, "&#123;").replace(/\}/g, "&#125;");

/** Our own CSS and JS: Liquid must leave it alone, and it must not be able to end its own tag. */
const raw = (code: string) => `{% raw %}${code.replace(/<\/(script|style)/gi, "<\\/$1")}{% endraw %}`;

export const LOOKS = ["glass", "paper", "poster", "clean"];

/** Storefront strings by language: { en: { key: text }, de: ... }, from the extension's locale files. */
export type Strings = Record<string, Record<string, string>>;

const KEYS = [
  "your_rating", "review_title", "review_body", "your_name", "add_media", "submit_review", "submitting", "thanks",
  "thanks_published", "thanks_pending", "reward_title", "stars_label", "error", "choose_rating", "optional",
  "w_hint", "w_remove", "w_max", "w_type", "w_size", "w_total", "w_rejected", "w_more", "w_review_product",
];

export interface WritePageAssets {
  css: string;
  js: string;
  strings: Strings;
}

/** The store's language is only known to Liquid, so it picks: one branch per language, English last. */
function byLanguage(strings: Strings, render: (t: (key: string) => string, lang: string) => string) {
  const text = (lang: string) => (key: string) => strings[lang]?.[key] ?? strings.en?.[key] ?? key;
  const others = Object.keys(strings).filter((l) => l !== "en");
  if (!others.length) return render(text("en"), "en");
  return `{% case request.locale.iso_code %}${others.map((l) => `{% when '${l}' %}${render(text(l), l)}`).join("")}{% else %}${render(text("en"), "en")}{% endcase %}`;
}

const fill = (text: string, vars: Record<string, string>) =>
  Object.entries(vars).reduce((s, [k, v]) => s.split(`[${k}]`).join(v), text);

function stringsTag(strings: Strings) {
  const json = byLanguage(strings, (t) =>
    raw(JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, t(k)]))).replace(/</g, "\\u003c")),
  );
  return `<script type="application/json" data-bb-i18n>${json}</script>`;
}

const PAGE_CSS = `
.bb-wp{position:relative;width:min(100%,100vw - 32px);max-width:960px;margin:0 auto;padding:32px 0 64px}
.bb-wp .bb-write{min-height:560px}
.bb-wp .bb-seal{position:absolute;right:0;bottom:24px;width:24px;height:24px;overflow:hidden;border-radius:7px;line-height:0}
.bb-wp .bb-seal svg{display:block}
.bb-wn{width:min(100%,100vw - 32px);max-width:620px;margin:0 auto;padding:72px 0;text-align:center}
.bb-wn h1{margin:0 0 10px;line-height:1.15}
.bb-wn p{margin:0}
.bb-wn a{display:block;max-width:360px;margin:10px auto 0;padding:12px 16px;border:1px solid rgba(127,127,127,.5);border-radius:8px;color:inherit;font-weight:700;text-decoration:none}
.bb-wn a:hover{border-color:currentColor}`;

// Free plan attribution. App Store rule 5.1.4: on a storefront, one mark of 24x24 px or less.
const SEAL = `<a class="bb-seal" href="https://reviews.brainboxecomlab.com/?utm_source=widget" target="_blank" rel="noopener" aria-label="Powered by BrainBox Reviews"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect width="24" height="24" rx="7" fill="#4634B8"/><path d="M12 4.2l2.3 5 5.4.6-4 3.7 1.1 5.4L12 16.2l-4.8 2.7 1.1-5.4-4-3.7 5.4-.6z" fill="#FFB400"/></svg></a>`;

export interface WritePageInput {
  token: string;
  productTitle: string;
  productImage?: string | null;
  orderName: string;
  customerName: string;
  customerEmail: string;
  /** Stars already picked in the email, 0 to 5. */
  preset: number;
  look?: string | null;
  star: string;
  accent: string;
  questions?: ReviewQuestion[];
  /** Other products from the same order that still have no review. */
  more?: Array<{ title: string; url: string }>;
  watermark: boolean;
}

export function writePage(o: WritePageInput, assets: WritePageAssets) {
  const accent = hexColor(o.accent, "#111111");
  const attr = (name: string, value: string) => ` data-${name}="${safe(value)}"`;
  return `
<style>${raw(PAGE_CSS + assets.css)}</style>
<div class="page-width"><div class="bb-wp" id="bb-write-page"${attr("look", LOOKS.includes(o.look ?? "") ? o.look! : "glass")}${attr("token", o.token)}${attr("preset", String(o.preset))}${attr("product", o.productTitle)}${attr("image", o.productImage ?? "")}${attr("name", o.customerName)}${attr("email", o.customerEmail)}${attr("questions", JSON.stringify(o.questions ?? []))}${attr("more", JSON.stringify(o.more ?? []))}${attr("dark-accent", contrast(accent, "#ffffff") > 9 ? "1" : "")} data-locale="{{ request.locale.iso_code }}" style="--bb-star:${hexColor(o.star, "#FFB400")};--bb-accent:${accent};--bb-on-accent:${readableOn(accent)};--bb-radius:8px">
  <p id="bb-write-note" hidden>${byLanguage(assets.strings, (t) => safe(fill(t("w_order"), { order: o.orderName })))}</p>
  <div class="bb-write"></div>
  <noscript><p>This form needs JavaScript.</p></noscript>
  ${o.watermark ? SEAL : ""}
</div></div>
${stringsTag(assets.strings)}
<script>${raw(assets.js)}</script>
<script>${raw(`(function () {
  var el = document.getElementById("bb-write-page"), d = el.dataset;
  // A near-black button would vanish on a dark theme, so it takes the theme's text colour there.
  var ink = getComputedStyle(el).color.match(/[\\d.]+/g) || [0, 0, 0];
  if (d.darkAccent && +ink[0] + +ink[1] + +ink[2] > 420) {
    el.style.setProperty("--bb-accent", "#ffffff");
    el.style.setProperty("--bb-on-accent", "#111111");
  }
  window.__bbWrite(el.querySelector(".bb-write"), {
    page: true, look: d.look, token: d.token, preset: +d.preset, productTitle: d.product, image: d.image,
    name: d.name, email: d.email, locale: d.locale, questions: JSON.parse(d.questions), more: JSON.parse(d.more),
    note: document.getElementById("bb-write-note").textContent
  });
})();`)}</script>`;
}

/** The two dead ends: a link that no longer works, and a product that already has its review. */
export function writeNotice(
  o: { kind: "invalid" } | { kind: "already"; productTitle: string; more?: Array<{ title: string; url: string }> },
  strings: Strings,
) {
  const more = o.kind === "already" ? (o.more ?? []) : [];
  const links = more.map((m) => `<a href="${safe(m.url)}">${safe(m.title)}</a>`).join("");
  return `
<style>${raw(PAGE_CSS)}</style>
<div class="page-width"><div class="bb-wn">${byLanguage(strings, (t) =>
    o.kind === "invalid"
      ? `<h1>${safe(t("w_link_old"))}</h1><p>${safe(t("w_link_old_text"))}</p>`
      : `<h1>${safe(fill(t("w_already"), { product: o.productTitle }))}</h1>${more.length ? `<p>${safe(t("w_more"))}</p>` : ""}`,
  )}${links}</div></div>`;
}
