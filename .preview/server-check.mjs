/**
 * Runs every admin and storefront route's real loader and actions against a real, throwaway Postgres,
 * then renders each admin page on the server, as production does. Shopify itself is faked.
 *   DATABASE_URL=postgresql://... node .preview/server-check.mjs   (never point it at a real store's database)
 */
import { createHmac } from "node:crypto";
import path from "node:path";
import { createServer } from "vite";
if (!/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL ?? "")) throw new Error("Local databases only");
Object.assign(process.env, { SHOPIFY_API_SECRET: "test", SHOPIFY_API_KEY: "k", SHOPIFY_APP_URL: "https://app.example", NODE_ENV: "development" });
const root = path.resolve(import.meta.dirname, ".."), shop = "demo.myshopify.com", store = { look: null }, asked = [];
globalThis.__shopify = {
  graphql: async (query, o) => {
    asked.push(/(?:query|mutation) (\w+)/.exec(query)?.[1] ?? "?"); const v = o?.variables ?? {}; let data = {};
    if (/metafieldsSet/.test(query)) { const m = v.metafields; if (m[0].key === "look") store.look = m[0].value; data = { metafieldsSet: { metafields: m.map((x) => ({ value: x.value })), userErrors: [] } }; }
    else if (/currentAppInstallation/.test(query)) data = { currentAppInstallation: { id: "gid://shopify/AppInstallation/1", metafield: store.look ? { value: store.look } : null, activeSubscriptions: [] }, product: { featuredMedia: { preview: { image: { url: "https://cdn.shopify.com/a.jpg" } } } } };
    else if (/Product/.test(query)) { const p = { id: "gid://shopify/Product/1", title: "Dusk Mug", handle: "dusk-mug", featuredMedia: null, priceRangeV2: { minVariantPrice: { amount: "24.0", currencyCode: "GBP" } } }; data = { product: p, products: { nodes: [p], edges: [{ node: p }] }, metafieldsDelete: { userErrors: [] } }; }
    return { json: async () => ({ data }) };
  },
};
const stub = `const session = { shop: "${shop}", id: "s", accessToken: "x" }; const admin = globalThis.__shopify;
const billing = { check: async () => ({ hasActivePayment: false, appSubscriptions: [] }), require: async () => ({}), request: async () => null, cancel: async () => ({}) };
export const authenticate = { admin: async () => ({ session, admin, billing, redirect: (u) => new Response(null, { status: 302, headers: { location: u } }), cors: (r) => r }), public: { appProxy: async () => ({ session, admin, liquid: (b) => new Response(b, { headers: { "Content-Type": "application/liquid" } }) }) } };
export const unauthenticated = { admin: async () => ({ session, admin }) }; export const login = async () => ({}); export const registerWebhooks = async () => {}; export const sessionStorage = {}; export default {}; export const apiVersion = "2026-10"; export const addDocumentResponseHeaders = () => {};`;
const vite = await createServer({ root, configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, watch: null }, esbuild: { jsx: "automatic" }, optimizeDeps: { noDiscovery: true, include: [] }, ssr: { external: ["@prisma/client"] },
  plugins: [{ name: "fake-shopify", enforce: "pre", resolveId: (id) => (/(^|\/)shopify\.server$/.test(id) ? "\0shopify" : null), load: (id) => (id === "\0shopify" ? stub : null) }] });
const mod = (f) => vite.ssrLoadModule(`/app/${f}`), { default: db } = await mod("db.server.ts");
await db.review.deleteMany({}); await db.question.deleteMany({}); await db.reviewRequest.deleteMany({}); await db.productGroup.deleteMany({}); await db.shopSettings.deleteMany({});
const { getSettings } = await mod("models/shop.server.ts"), { signToken } = await mod("lib/token.server.ts");
const React = await import("react"), { renderToString } = await import("react-dom/server"), RR = await import("react-router");
const N = Number(process.env.N ?? 12000);
let fail = 0; const ok = (name, good, extra = "") => { if (!good) fail++; console.log(good ? "ok  " : "FAIL", name, extra); };
const PAGES = ["_index", "reviews._index", "reviews.$id", "widgets", "questions", "requests", "import", "groups", "integrations", "settings", "plans"];
async function pages(label) {
  for (const p of PAGES) {
    const m = await mod(`routes/app.${p}.tsx`), id = (await db.review.findFirst({ where: { shop } }))?.id, url = "/app" + (p === "_index" ? "" : "/" + p.replace("._index", "").replace("$id", id ?? "").replace(".", "/"));
    if (p === "reviews.$id" && !id) continue;
    try {
      const h = RR.createStaticHandler([{ path: p === "_index" ? "/app" : "/app/" + p.replace("._index", "").replace(".$id", "/:id"), loader: m.loader, Component: m.default }]), t = Date.now();
      const ctx = await h.query(new Request("https://app.example" + url)), ms = Date.now() - t; if (ctx instanceof Response) throw new Error("redirect " + ctx.headers.get("location"));
      if (ctx.errors) throw Object.values(ctx.errors)[0];
      const html = renderToString(React.createElement(RR.StaticRouterProvider, { router: RR.createStaticRouter(h.dataRoutes, ctx), context: ctx }));
      ok(`${label} ${url.replace(id ?? "~", ":id")}`, html.length > 500, `${ms} ms, ${Math.round(html.length / 1024)} KB html, ${Math.round(JSON.stringify(ctx.loaderData).length / 1024)} KB data`);
    } catch (e) { ok(`${label} ${url}`, false, String(e?.stack ?? e?.statusText ?? e).slice(0, 700)); }
  }
}
await getSettings(shop); await pages("new store ");
await db.review.createMany({ data: Array.from({ length: N }, (_, i) => ({ id: `r${i}`, shop, productId: String(1 + (i % 9)), productTitle: "Dusk Mug", productHandle: "dusk-mug", rating: 5 - (i % 11 ? i % 3 : 4), title: `T${i}`, body: `Body {{ shop.email }} <b>${i}</b>`, authorName: "Ada Obi", verified: i % 3 > 0, status: i % 40 ? "published" : "pending", createdAt: new Date(Date.now() - i * 36e5) })) });
await db.reviewMedia.createMany({ data: Array.from({ length: Math.min(N, 600) }, (_, i) => ({ reviewId: `r${i * 3}`, type: i % 7 ? "image" : "video", url: `https://cdn.shopify.com/${i}.jpg` })).filter((m) => Number(m.reviewId.slice(1)) < N) });
await db.question.createMany({ data: ["pending", "published", "rejected"].map((status, i) => ({ shop, productId: "1", productTitle: "Dusk Mug", body: `Q${i}?`, askerName: "Ada", status, answer: i === 1 ? "Yes" : null })) });
await db.reviewRequest.create({ data: { id: "q1", shop, orderId: "o1", orderName: "#1001", customerEmail: "a@example.com", customerName: "Ada {{ x }}", productIds: JSON.stringify([{ id: "1", title: "Dusk Mug", handle: "dusk-mug" }, { id: "2", title: "Dawn Mug", handle: "dawn-mug" }]), sendAt: new Date(), status: "sent", sentAt: new Date() } });
await pages("busy store");
await db.shopSettings.update({ where: { shop }, data: { plan: "pro", formQuestions: JSON.stringify([{ id: "fit", type: "scale", label: "Fit", low: "Small", high: "Large" }]) } });
await pages("pro store ");
const sign = (url) => { // as Shopify does for storefront requests
  const u = new URL(url, "https://app.example"); u.searchParams.set("timestamp", String(Math.floor(Date.now() / 1000)));
  const text = [...u.searchParams].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("");
  u.searchParams.set("signature", createHmac("sha256", process.env.SHOPIFY_API_SECRET).update(text).digest("hex")); return u.pathname + u.search;
};
const call = async (f, kind, url, form) => { if (f.startsWith("proxy.")) url = sign(url); const m = await mod(`routes/${f}.tsx`), request = new Request("https://app.example" + url, form ? { method: "POST", body: new URLSearchParams(form) } : undefined); const id = /reviews\/(\w+)/.exec(url)?.[1]; const r = await m[kind]({ request, params: { id }, context: {} }); return r instanceof Response ? (r.headers.get("content-type")?.includes("json") ? r.json() : r.text()) : r; };
const proxy = async (name, url, test) => { try { const r = await call(name.split(" ")[0], "loader", url); ok(name, test(r), typeof r === "string" ? `${Math.round(r.length / 1024)} KB` : JSON.stringify(r).slice(0, 90)); } catch (e) { ok(name, false, String(e.stack).slice(0, 500)); } };
await db.shopSettings.update({ where: { shop }, data: { plan: "pro" } }); // the Plans page above asked fake Shopify and found no subscription
const s = `shop=${shop}`, tok = encodeURIComponent(signToken({ r: "q1", p: "1" }));
await proxy("proxy.reviews product", `/proxy/reviews?${s}&product_id=1`, (r) => r.reviews.length && r.config.watermark === false);
await proxy("proxy.reviews carousel", `/proxy/reviews?${s}&mode=carousel&limit=30`, (r) => r.reviews.length === 30);
await proxy("proxy.reviews summary", `/proxy/reviews?${s}&mode=summary`, (r) => r.summary.count > 0);
await proxy("proxy.questions pro", `/proxy/questions?${s}&product_id=1`, (r) => r.config.watermark === false);
await proxy("proxy.write pro", `/proxy/write?${s}&token=${tok}&rating=4`, (r) => r.includes('data-preset="4"') && !r.includes('class="bb-seal"') && !r.includes("{{ x }}"));
await proxy("proxy.write bad link", `/proxy/write?${s}&token=nope`, (r) => r.length > 50 && !r.includes("bb-write-page\""));
await proxy("app.pulse", `/app/pulse?at=0`, (r) => r.total === N && r.review.id === `r${N - 1 - ((N - 1) % 40 ? 0 : 1)}`);
await db.shopSettings.update({ where: { shop }, data: { plan: "free" } });
await proxy("proxy.questions free", `/proxy/questions?${s}&product_id=1`, (r) => r.config.watermark === true);
await proxy("proxy.write free", `/proxy/write?${s}&token=${tok}`, (r) => r.includes('class="bb-seal"'));
const act = async (name, f, url, form, test) => { try { const r = await call(f, "action", url, form); ok(name, await test(r), JSON.stringify(r)?.slice(0, 100)); } catch (e) { ok(name, false, String(e.stack ?? e).slice(0, 500)); } };
await act("pick a look", "app.widgets", "/app/widgets", { look: "paper" }, (r) => r.ok && store.look === "paper");
await act("refuse an unknown look", "app.widgets", "/app/widgets", { look: "<script>" }, (r) => !r.ok && store.look === "paper");
await act("publish a review", "app.reviews.$id", "/app/reviews/r0", { intent: "save", status: "published" }, async (r) => r.ok && (await db.review.findUnique({ where: { id: "r0" } })).status === "published");
await act("a merchant can't edit a review", "app.reviews.$id", "/app/reviews/r0", { intent: "save", status: "published", body: "HACK", rating: "5", title: "HACK", authorName: "HACK", createdAt: "2020-01-01" }, async () => { const r = await db.review.findUnique({ where: { id: "r0" } }); return r.body.startsWith("Body") && r.title === "T0" && r.authorName === "Ada Obi" && r.rating === 1 && r.createdAt > new Date(Date.now() - 864e5); });
await act("reply", "app.reviews.$id", "/app/reviews/r0", { intent: "reply", reply: "Thank you" }, async (r) => r.ok && (await db.review.findUnique({ where: { id: "r0" } })).reply === "Thank you");
const q0 = await db.question.findFirst({ where: { shop, status: "pending" } });
await act("answer a question", "app.questions", "/app/questions", { intent: "answer", id: q0.id, answer: "It is." }, async (r) => r.ok && (await db.question.findUnique({ where: { id: q0.id } })).answer === "It is.");
console.log(fail ? `${fail} FAILED` : "everything passed", "| Shopify calls:", [...new Set(asked)].join(", "));
await vite.close(); await db.$disconnect(); process.exit(fail ? 1 : 0);
