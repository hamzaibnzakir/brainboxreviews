/**
 * The review page that emails link to, rendered by the real code (app/lib/write-page.ts) and real
 * Liquid, inside the made-up store:
 *   write.html?look=glass|paper|poster|clean&theme=light|dark|warm&rating=0..5&plan=free|pro&lang=en|de|...
 *             &state=write|already|invalid&more=1&image=0&accent=111111&star=FFB400
 *             &sent=pending|published|files|error|offline     what the server answers
 */
import { Liquid } from "liquidjs";
import "./store.css";
import { writeNotice, writePage, type Strings } from "../app/lib/write-page";
import css from "../extensions/brainbox-reviews/assets/bb-write.css?raw";
import js from "../extensions/brainbox-reviews/assets/bb-write.js?raw";

const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d;
const lang = get("lang", "en"), pro = get("plan", "free") === "pro";
document.documentElement.dataset.theme = get("theme", "light");
document.documentElement.lang = lang;

const strings: Strings = {};
for (const [path, file] of Object.entries(import.meta.glob("../extensions/brainbox-reviews/locales/*.json", { eager: true, import: "default" })) as [string, { brainbox: Record<string, string> }][]) strings[path.split("/").pop()!.split(".")[0]] = { ...file.brainbox };
// Strings that are waiting to be merged into the locale files.
for (const file of Object.values(import.meta.glob("./strings/*.json", { eager: true, import: "default" })) as Record<string, Record<string, string>>[]) for (const [key, by] of Object.entries(file)) for (const l in by) if (strings[l]) strings[l][key] = by[l];

const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  if (init?.method !== "POST") return realFetch(input, init);
  await new Promise((r) => setTimeout(r, Number(get("delay", "500"))));
  const sent = get("sent", "pending");
  if (sent === "offline") throw new TypeError("Failed to fetch");
  const body = sent === "error" ? { ok: false, error: "Too many reviews submitted. Please try again later." } : { ok: true, status: sent === "published" ? "published" : "pending", reward: null, rejectedFiles: sent === "files" ? 1 : 0 };
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
};

const more = q.get("more") ? [{ title: "Linen Apron", url: "?rating=0" }, { title: "Cedar Candle", url: "?rating=0" }] : [];
const state = get("state", "write");
const page = state === "invalid" ? writeNotice({ kind: "invalid" }, strings) : state === "already" ? writeNotice({ kind: "already", productTitle: "Dusk Mug", more }, strings) : writePage({
  token: "sample", productTitle: "Dusk Mug", productImage: get("image", "1") === "0" ? null : new URL("shots/product.webp", document.baseURI).href, orderName: "#1284", customerName: "Tunde", customerEmail: "tunde@example.com",
  preset: Number(get("rating", "0")), look: get("look", "glass"), star: `#${get("star", "FFB400")}`, accent: `#${get("accent", "111111")}`, watermark: !pro, more,
  questions: pro ? [{ id: "fit", type: "scale", label: "Size", low: "Runs small", high: "Runs large" }, { id: "use", type: "choice", label: "Used for", options: ["Coffee", "Tea", "Gift"] }] : [],
}, { css, js, strings });

const html = await new Liquid().parseAndRender(page, { request: { locale: { iso_code: lang } } });
document.getElementById("store")!.innerHTML = `<header class="top"><b>Dusk &amp; Daughters</b><nav><a href="#">Shop</a><a href="#">Journal</a><a href="#">About</a></nav></header><main>${html}</main><footer class="foot"><span>Dusk &amp; Daughters is a made-up shop with a sample order.</span></footer>`;
// Scripts set through innerHTML don't run by themselves.
document.querySelectorAll("#store main script:not([type])").forEach((old) => { const s = document.createElement("script"); s.textContent = old.textContent; old.replaceWith(s); });
