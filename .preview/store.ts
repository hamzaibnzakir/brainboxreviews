/**
 * A made-up store that renders the real theme blocks (Liquid, CSS, JS) with sample reviews, plus a
 * small theme editor built from each block's schema. Everything can be set from the address:
 *   store.html?page=product|home|reviews&theme=light|dark|warm&look=glass|paper|poster|clean
 *             &plan=free|pro&empty=1&panel=0&repeat=1 (carousel may repeat reviews, to test 30)&reviews-carousel.limit=6   (block.setting=value)
 */
import { Liquid } from "liquidjs";
import "./store.css";
import { db } from "./data";

const files = import.meta.glob("../extensions/brainbox-reviews/{blocks,snippets}/*.liquid", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const en = (Object.values(import.meta.glob("../extensions/brainbox-reviews/locales/en.default.json", { import: "default", eager: true }))[0] as any).brainbox as Record<string, string>;
/** New strings waiting to be translated into the extension: .preview/strings/<lane>.json = { key: { en, de, ... } } */
const extra = Object.assign({}, ...Object.values(import.meta.glob("./strings/*.json", { import: "default", eager: true }))) as Record<string, Record<string, string>>;
const text = { ...en, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, v.en])) } as Record<string, string>;
const src = (kind: string, name: string) => files[`../extensions/brainbox-reviews/${kind}/${name}.liquid`];
const BASE = new URL(import.meta.env.BASE_URL, document.baseURI).href;

const q = new URLSearchParams(location.search);
const get = (k: string, d: string) => q.get(k) ?? d;
const empty = q.get("empty") === "1";
const PAGES: Record<string, [string, string[]]> = {
  product: ["Product page", ["star-rating", "product-reviews", "questions"]],
  home: ["Home page", ["reviews-carousel", "trust-badge"]],
  reviews: ["All reviews", ["trust-badge", "all-reviews"]],
};
const page = PAGES[get("page", "product")] ? get("page", "product") : "product";
const theme = get("theme", "light"), look = get("look", ""), plan = get("plan", "free");
document.documentElement.dataset.theme = theme;

// ------------------------------------------------------------------ mock review feed
const handle = (t: string) => t.toLowerCase().replace(/\W+/g, "-");
const COUNTRY = ["NG", "GB", "US", "DE", null, "NL", "IT", null];
const questions = [
  { id: "fit", type: "scale", label: "Size", low: "Runs small", high: "Runs large", options: [] },
  { id: "use", type: "choice", label: "Used for", low: "", high: "", options: ["Coffee", "Tea", "Gift"] },
];
const pub = empty ? [] : db.reviews.filter((r) => r.status === "published").map((r, i) => ({
  id: r.id, rating: r.rating, title: r.title || null, body: r.body, author: r.author, country: COUNTRY[i % COUNTRY.length], verified: i % 6 !== 0, featured: r.featured, reply: r.reply,
  helpful: (i * 5) % 9, answers: plan === "pro" ? { fit: String(2 + (i % 3)), use: ["Coffee", "Tea", "Gift"][i % 3] } : {}, productTitle: r.product, productHandle: handle(r.product), createdAt: r.createdAt,
  media: r.photos.map((url) => ({ type: "image", url, thumb: null })),
}));
const own = pub.filter((r) => r.productTitle === "Dusk Mug");
const sum = (l: typeof pub) => { const d: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; l.forEach((r) => d[r.rating]++); return { count: l.length, average: l.length ? l.reduce((t, r) => t + r.rating, 0) / l.length : 0, distribution: d }; };
const config = { questions: plan === "pro" ? questions : [], starColor: "#FFB400", accentColor: "#111111", heading: null, watermark: plan !== "pro", qaEnabled: true, reward: null };
const asked = empty ? [] : [
  { id: "q1", body: "Does it fit under a normal coffee machine?", author: "Ade B.", createdAt: new Date(Date.now() - 9 * 864e5).toISOString(), answer: "Yes. It's 9.5 cm tall, so it fits under most of them." },
  { id: "q2", body: "Is the glaze safe for the dishwasher?", author: "Kim L.", createdAt: new Date(Date.now() - 21 * 864e5).toISOString(), answer: "It is. We test every batch on a normal 60 degree cycle." },
];
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = new URL(String(input instanceof Request ? input.url : input), location.href), at = url.pathname.split("/apps/brainbox")[1];
  if (at === undefined) return realFetch(input, init);
  await new Promise((r) => setTimeout(r, Number(get("delay", "120"))));
  // &sent=published | error | offline | files shows how the review form deals with each answer.
  if (init?.method === "POST" && at.startsWith("/submit") && q.get("sent") === "offline") throw new TypeError("Failed to fetch");
  if (init?.method === "POST" && at.startsWith("/submit") && q.get("sent") === "error") return json({ ok: false, error: "You have already reviewed this product. Thank you!" }, 409);
  if (init?.method === "POST") return json({ ok: true, status: q.get("sent") === "published" ? "published" : "pending", reward: null, rejectedFiles: q.get("sent") === "files" ? 1 : 0 });
  const p = url.searchParams, mode = p.get("mode");
  if (at.startsWith("/questions")) return json({ enabled: true, config, questions: asked, total: asked.length, page: 1, pages: 1 });
  if (mode === "summary") return json({ config, summary: { ...sum(pub), verifiedPercent: 83 } });
  if (mode === "carousel") return json({ config, summary: sum(pub), reviews: pub.filter((r) => r.rating >= (Number(p.get("min_rating")) || 4) && r.body).sort((a, b) => Number(b.media.length > 0) - Number(a.media.length > 0)).filter((r, i, l) => q.get("repeat") === "1" || l.findIndex((x) => x.body === r.body) === i).slice(0, Number(p.get("limit")) || 12) });
  const all = mode === "all" ? pub : own, star = Number(p.get("rating")) || 0, per = Number(p.get("per_page")) || 6, n = Number(p.get("page")) || 1, sort = p.get("sort");
  const list = all.filter((r) => !star || r.rating === star);
  if (sort === "highest") list.sort((a, b) => b.rating - a.rating); if (sort === "lowest") list.sort((a, b) => a.rating - b.rating);
  if (sort === "media") list.sort((a, b) => b.media.length - a.media.length); if (sort === "helpful") list.sort((a, b) => b.helpful - a.helpful);
  const answers = plan === "pro" && own.length ? [{ id: "fit", type: "scale", label: "Size", low: "Runs small", high: "Runs large", average: 3.1, count: own.length }, { id: "use", type: "choice", label: "Used for", count: own.length, counts: { Coffee: 22, Tea: 14, Gift: 9 } }] : [];
  return json({ config, summary: sum(all), gallery: n === 1 ? all.flatMap((r) => r.media.map((m) => ({ type: m.type, url: m.url, thumbnailUrl: null }))).slice(0, 12) : [], insight: plan === "pro" && all.length ? { summary: "Buyers like the deep violet glaze and the comfortable handle. A few mention the colour is darker than on screen.", highlights: ["Colour", "Handle", "Keeps heat"] } : null, answers, reviews: list.slice((n - 1) * per, n * per), page: n, pages: Math.max(1, Math.ceil(list.length / per)), total: list.length });
};

// --------------------------------------------------------------------- Liquid
const liquid = new Liquid({ templates: Object.fromEntries(Object.entries(files).filter(([k]) => k.includes("/snippets/")).map(([k, v]) => [k.split("/").pop()!.replace(".liquid", ""), v])) });
// Strings waiting to be merged go into the storefront's string list too, as they will once they are.
liquid.options.templates!["bb-i18n"] = liquid.options.templates!["bb-i18n"].replace(/\}<\/script>/, `${Object.keys(extra).map((k) => `,"${k}":{{ 'brainbox.${k}' | t | json }}`).join("")}}</script>`);
liquid.registerFilter("asset_url", (n: string) => `${BASE}ext/${n}`);
liquid.registerFilter("stylesheet_tag", (u: string) => `<link rel="stylesheet" href="${u}">`);
liquid.registerFilter("t", (k: string) => (text[k.split(".").pop()!] ?? k).replace(/&/g, "&amp;").replace(/'/g, "&#39;"));
liquid.registerFilter("image_url", (u: string) => u);
const schemas: Record<string, any> = {}, bodies: Record<string, string> = {};
for (const k of Object.keys(files)) {
  if (!k.includes("/blocks/")) continue;
  const name = k.split("/").pop()!.replace(".liquid", ""), m = /\{% schema %\}([\s\S]*?)\{% endschema %\}/.exec(files[k])!;
  schemas[name] = JSON.parse(m[1]); bodies[name] = src("blocks", name).replace(m[0], "").replace(/<script src=[\s\S]*?<\/script>/g, "");
}
const s0 = sum(own), product = { id: "1", title: "Dusk Mug", handle: "dusk-mug", url: "/products/dusk-mug", metafields: { reviews: { rating: { value: { rating: s0.average.toFixed(1) } }, rating_count: { value: s0.count } } } };
function settings(name: string) {
  const out: Record<string, unknown> = {};
  for (const s of schemas[name].settings) if (s.id) {
    const v = q.get(`${name}.${s.id}`), d = s.id === "look" && look ? look : s.default;
    out[s.id] = v === null ? d : s.type === "checkbox" ? v === "true" : s.type === "range" ? Number(v) : v;
    if (theme === "dark" && v === null && s.id === "accent_color") out[s.id] = "#ffffff";
  }
  return out;
}
const block = (name: string) => liquid.parseAndRender(bodies[name], { block: { settings: settings(name), shopify_attributes: "" }, product, customer: null, routes: { root_url: "/" }, request: { page_type: page === "product" ? "product" : "index", origin: "", locale: { iso_code: "en" } }, cart: { currency: { iso_code: "GBP" } }, app: { metafields: { brainbox: { look: { value: get("applook", "") || undefined } } } } });

// ---------------------------------------------------------------------- pages
const shot = (n: string) => `${BASE}shots/${n}.webp`;
async function render() {
  const b = Object.fromEntries(await Promise.all([...PAGES[page][1], "brainbox-core"].map(async (n) => [n, await block(n)])));
  const main = page === "product"
    ? `<section class="pdp"><div class="pdp__pic"><img src="${shot("product")}" alt="Dusk Mug"></div><div class="pdp__info"><h1>Dusk Mug</h1>${b["star-rating"]}<p class="price">&pound;24.00</p><p>Hand-dipped stoneware with a deep violet glaze and a raw clay base. Holds 340 ml.</p><button class="buy">Add to cart</button></div></section>${b["product-reviews"]}${b.questions}`
    : page === "home"
      ? `<section class="hero"><img src="${shot("window")}" alt=""><div><h1>Slow things for quick mornings</h1><button class="buy">Shop all</button></div></section>${b["reviews-carousel"]}${b["trust-badge"]}`
      : `${b["trust-badge"]}${b["all-reviews"]}`;
  document.getElementById("store")!.innerHTML = `<header class="top"><b>Dusk &amp; Daughters</b><nav><a href="#">Shop</a><a href="#">Journal</a><a href="#">About</a></nav></header><main>${main}</main><footer class="foot"><span>Dusk &amp; Daughters is a made-up shop with sample reviews.</span></footer>${b["brainbox-core"]}`;
}

// ------------------------------------------------------------ small theme editor
const go = (k: string, v: string | null) => { const p = new URLSearchParams(location.search); if (v === null || v === "") p.delete(k); else p.set(k, v); location.search = p.toString(); };
const pick = (label: string, key: string, now: string, opts: [string, string][]) => `<label><span>${label}</span><select data-k="${key}">${opts.map(([v, l]) => `<option value="${v}"${v === now ? " selected" : ""}>${l}</option>`).join("")}</select></label>`;
function panel() {
  if (get("panel", "1") === "0") return;
  const el = document.createElement("aside"); el.className = "ed"; el.dataset.open = get("open", innerWidth > 1200 ? "1" : "0");
  const looks = schemas["product-reviews"].settings.find((s: any) => s.id === "look")?.options.filter((o: any) => o.value !== "app").map((o: any) => [o.value, o.label]) ?? [];
  el.innerHTML = `<button class="ed__tab" type="button">Customize</button><div class="ed__in">${pick("Page", "page", page, Object.entries(PAGES).map(([k, v]) => [k, v[0]]))}${pick("Look", "look", look || "glass", looks)}${pick("Store theme", "theme", theme, [["light", "Light"], ["dark", "Dark"], ["warm", "Warm"]])}${pick("Plan", "plan", plan, [["free", "Free"], ["pro", "Pro"]])}${pick("Reviews", "empty", empty ? "1" : "", [["", "Plenty"], ["1", "None yet"]])}${[...PAGES[page][1], "brainbox-core"].map((n) => { const v = settings(n); return `<details><summary>${schemas[n].name}</summary>${schemas[n].settings.filter((s: any) => ["select", "checkbox", "range", "color"].includes(s.type) && s.id !== "look").map((s: any) => { const k = `${n}.${s.id}`, x = String(v[s.id]); return s.type === "select" ? pick(s.label, k, x, s.options.map((o: any) => [o.value, o.label])) : `<label><span>${s.label}</span><input data-k="${k}" ${s.type === "checkbox" ? `type="checkbox"${x === "true" ? " checked" : ""}` : `type="${s.type}" value="${x}" min="${s.min ?? ""}" max="${s.max ?? ""}" step="${s.step ?? ""}"`}></label>`; }).join("")}</details>`; }).join("")}<p class="ed__more">Also see: <a href="${BASE}write.html?look=${look || "glass"}">the review page from emails</a>, <a href="${BASE}emails.html">the emails</a>, <a href="${BASE}index.html">the app</a>.</p></div>`;
  el.addEventListener("change", (e) => { const i = e.target as HTMLInputElement; go(i.dataset.k!, i.type === "checkbox" ? String(i.checked) : i.value); });
  el.querySelector(".ed__tab")!.addEventListener("click", () => { el.dataset.open = el.dataset.open === "1" ? "0" : "1"; });
  document.body.appendChild(el);
}
await render(); panel();
const css = document.createElement("link"); css.rel = "stylesheet"; css.href = `${BASE}ext/brainbox.css`; document.head.appendChild(css);
const js = document.createElement("script"); js.src = `${BASE}ext/brainbox.js`; document.body.appendChild(js);
