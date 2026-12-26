/**
 * Every email shoppers get, built by the real code (app/lib/email-html.ts) with a sample order.
 *   emails.html?plan=free|pro&width=390|640&mode=light|dark&images=on|off&star=FFB400&only=0..2
 */
import { fillTemplate, requestEmail, type RequestEmailInput } from "../app/lib/email-html";

const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d;
/** Shopify's image CDN sends the crop the email asks for, so the sample photos are cropped the same way. */
async function pic(n: string, w: number, h: number) {
  const img = new Image(), c = document.createElement("canvas");
  img.src = new URL(`shots/${n}.webp`, document.baseURI).href;
  await img.decode();
  const k = Math.max(w / img.width, h / img.height);
  [c.width, c.height] = [w, h];
  c.getContext("2d")!.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
  return c.toDataURL("image/jpeg", 0.85);
}
const options: Record<string, [string, [string, string][]]> = {
  plan: ["Plan", [["free", "Free"], ["pro", "Pro"]]],
  width: ["Width", [["390", "Phone"], ["640", "Computer"]]],
  mode: ["Mode", [["light", "Light"], ["dark", "Dark"]]],
  images: ["Images", [["on", "Shown"], ["off", "Blocked"]]],
};
const form = document.getElementById("set") as HTMLFormElement;
form.innerHTML = Object.entries(options).map(([k, [label, list]]) => `<label>${label}<select name="${k}">${list.map(([v, l]) => `<option value="${v}"${get(k, list[0][0]) === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>`).join("");
form.addEventListener("change", (e) => { const s = e.target as HTMLSelectElement; q.set(s.name, s.value); location.search = q.toString(); });

const vars = { shop_name: "Dusk & Daughters", customer_name: "Tunde", order_name: "#1284" };
// The app's default texts (prisma/schema.prisma), as a store has them before changing anything.
const base: RequestEmailInput = {
  shopName: vars.shop_name, orderName: vars.order_name, star: `#${get("star", "FFB400")}`,
  heading: "We'd love your feedback",
  body: fillTemplate("Hi {customer_name}, thanks for shopping with {shop_name}! Could you take a moment to review what you bought? It really helps us and other shoppers.", vars),
  products: [{ title: "Dusk Mug", image: await pic("product", 1120, 680), url: "write.html?token=sample" }],
  unsubscribe: "#", isReminder: false, watermark: get("plan", "free") !== "pro",
  brand: { url: "https://reviews.brainboxecomlab.com", mark: new URL("email-mark.png", document.baseURI).href },
};
const mails: [string, string, RequestEmailInput][] = [
  ["Review request, one product", "How did you like your order from Dusk & Daughters?", base],
  ["Review request, several products", "How did you like your order from Dusk & Daughters?", { ...base, products: [{ ...base.products[0], image: await pic("product", 160, 160) }, { title: "Two-mug set, violet and clay", image: await pic("pair", 160, 160), url: "write.html?token=sample" }, { title: "Linen Apron", image: null, url: "write.html?token=sample" }] }],
  ["Reminder", "Reminder: How did you like your order from Dusk & Daughters?", { ...base, isReminder: true }],
];
const width = Number(get("width", "390"));
mails.forEach(([name, subject, input], i) => {
  if (q.has("only") && Number(q.get("only")) !== i) return;
  let html = requestEmail(input);
  if (get("mode", "light") === "dark") html = html.replace("(prefers-color-scheme:dark)", "all");
  if (get("images", "on") === "off") html = html.replace(/<img src="[^"]*"/g, '<img src="data:,"');
  const frame = Object.assign(document.createElement("iframe"), { title: name, width: String(width), srcdoc: html.replace("<head>", '<head><base target="_blank">') });
  frame.addEventListener("load", () => { const d = frame.contentDocument!; frame.height = String(d.body.scrollHeight + 2); });
  const fig = document.createElement("figure"), cap = document.createElement("figcaption"), b = document.createElement("b");
  b.textContent = name;
  cap.append(b, `Subject: ${subject}`);
  fig.append(cap, frame);
  document.getElementById("mails")!.append(fig);
});
