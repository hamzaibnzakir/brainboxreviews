import { useEffect, useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import { Outlet, RouterProvider, createHashRouter, useLocation, useNavigate, useRevalidator } from "react-router";
import "../app/styles/admin.css";
import "./shell.css";
import { arrive, db, fill, type R } from "./data";
import Home from "../app/routes/app._index";
import Reviews from "../app/routes/app.reviews._index";
import Review from "../app/routes/app.reviews.$id";
import Requests from "../app/routes/app.requests";
import Import from "../app/routes/app.import";
import Plans from "../app/routes/app.plans";
import { reviewGoal } from "../app/lib/goal";
import { parseReviewsCsv } from "../app/lib/importers/csv-formats";
import { buildSampleCsv } from "../app/lib/importers/csv-sample";

Object.defineProperty(globalThis, "__theme", { get: () => db.theme });
const pub = () => db.reviews.filter((r) => r.status === "published");
const summary = () => { const p = pub(), d: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; p.forEach((r) => d[r.rating]++); return { count: p.length, average: p.length ? p.reduce((t, r) => t + r.rating, 0) / p.length : 0, distribution: d }; };
const print = (l: R[]) => l.slice(0, 8).map((r) => ({ id: r.id, rating: r.rating, title: r.title, body: r.body, author: r.author }));
const home = () => {
  const s = summary(), daily = Array(30).fill(0), all = db.reviews;
  all.forEach((r) => { const i = 29 - Math.floor((Date.now() - +new Date(r.createdAt)) / 864e5); if (i >= 0) daily[i]++; });
  const last30 = daily.reduce((a, b) => a + b, 0);
  return { plan: db.plan, summary: s, pending: all.filter((r) => r.status === "pending").length, unansweredQuestions: db.questions, withPhotos: all.filter((r) => r.photos.length).length, reviewsThisMonth: last30, hasProducts: true, totalReviews: all.length, daily, last30, rewardEnabled: false, recent: all.filter((r) => r.status !== "rejected").slice(0, 8).map((r) => ({ ...r, photo: r.photos[0] ?? null })), requestsSent: db.sent, conversion: db.sent ? 18 : 0, emailsUsed: db.today, emailReady: true,
    links: { addProduct: "#", enableEmbed: "#", addWidget: "#", addBadge: "#", addQa: "#", addCarousel: "#" } };
};
const PER = 25;
const reviews = ({ request }: { request: Request }) => {
  const q = new URL(request.url).searchParams, f = { status: q.get("status") ?? "", rating: Number(q.get("rating")) || 0, source: q.get("source") ?? "", q: q.get("q") ?? "" }, page = Number(q.get("page")) || 1;
  const hit = db.reviews.filter((r) => (!f.status || r.status === f.status) && (!f.rating || r.rating === f.rating) && (!f.source || (f.source === "web" ? r.source === "Website" : f.source === "email" ? r.source.startsWith("Review") : r.source === "CSV")) && (!f.q || `${r.title} ${r.body} ${r.author} ${r.product}`.toLowerCase().includes(f.q.toLowerCase())));
  const counts: Record<string, number> = {}; db.reviews.forEach((r) => (counts[r.status] = (counts[r.status] ?? 0) + 1));
  const row = (r: R) => ({ ...r, photo: r.photos[0] ?? null, media: r.photos.length, mediaCount: r.photos.length, replied: !!r.reply });
  return { total: hit.length, page, pages: Math.max(1, Math.ceil(hit.length / PER)), filters: f, level: reviewGoal(pub().length).level, queue: db.reviews.filter((r) => r.status === "pending").slice(0, 12).map(row), printed: print(pub()), counts, reviews: hit.slice((page - 1) * PER, page * PER).map(row) };
};
const act = async ({ request }: { request: Request }) => {
  const f = await request.formData(), intent = String(f.get("intent")), ids = String(f.get("ids") ?? "").split(",");
  if (intent === "delete") db.reviews = db.reviews.filter((r) => !ids.includes(r.id));
  db.reviews.forEach((r) => { if (ids.includes(r.id)) { if (["published", "pending", "rejected"].includes(intent)) r.status = intent; else r.featured = intent === "feature"; } });
  const verb: Record<string, string> = { published: "published", pending: "moved to pending", rejected: "hidden", feature: "featured", unfeature: "unfeatured", delete: "deleted" };
  return { ok: true, message: `${ids.length} review${ids.length === 1 ? "" : "s"} ${verb[intent]}` };
};
const one = ({ params }: any) => { const r = db.reviews.find((x) => x.id === params.id); if (!r) throw new Response("", { status: 404 }); return { pro: db.plan === "pro", aiReady: false, answers: [], review: { ...r, authorName: r.author, authorEmail: null, authorCountry: null, productTitle: r.product, productId: "1", sourceLabel: r.source, helpfulCount: 3, reward: null, media: r.photos.map((url, i) => ({ id: String(i), url, type: "image", thumbnailUrl: null })) } }; };
const oneAct = async ({ request, params }: any) => { const f = await request.formData(), r = db.reviews.find((x) => x.id === params.id)!, i = f.get("intent"); if (i === "reply") { r.reply = String(f.get("reply")); return { ok: true, message: "Reply saved" }; } r.status = String(f.get("status") ?? r.status); return { ok: true, message: "Review saved" }; };
const requests = ({ request }: { request: Request }) => { const status = new URL(request.url).searchParams.get("status") ?? "", done = Math.round(db.sent * 0.18); return { status, page: 1, pages: 1, counts: { scheduled: db.scheduled, sent: db.sent - done, completed: done }, stats: { scheduled: db.scheduled, sent: db.sent, reviewed: done, rate: db.sent ? 18 : 0 }, usage: { used: db.today, limit: db.plan === "pro" ? null : 30 }, delayDays: 7, printed: print(pub()), enabled: true, emailReady: true, requests: db.requests.filter((r) => !status || r.status === status) }; };
const reqAct = async ({ request }: { request: Request }) => { const f = await request.formData(), r = db.requests.find((x) => x.id === f.get("id")); if (f.get("intent") === "send") { r.status = "sent"; r.sentAt = new Date().toISOString(); db.scheduled--; db.sent++; db.today++; return { ok: true, message: "Email sent" }; } r.status = "cancelled"; return { ok: true, message: "Request cancelled" }; };
const importAct = async ({ request }: { request: Request }) => {
  const f = await request.formData(), file = f.get("file") as File, res = parseReviewsCsv(await file.text()), min = Number(f.get("minRating")) || 1, rows = res.rows.filter((r) => r.rating >= min);
  await new Promise((r) => setTimeout(r, 1300));
  rows.forEach((r, i) => db.reviews.push({ id: `i${Date.now()}${i}`, rating: r.rating, title: r.title ?? "", body: r.body, author: r.authorName ?? "Anonymous", product: r.productTitle ?? r.productHandle ?? "Product", status: "published", featured: false, verified: false, source: "CSV", photos: (r.media ?? []).map((m) => m.url), reply: r.reply ?? null, createdAt: new Date(r.createdAt ?? Date.now()).toISOString() }));
  db.jobs.unshift({ id: `j${Date.now()}`, type: "csv", status: "done", product: null, url: null, imported: rows.length, skipped: res.skipped, total: rows.length + res.skipped, error: null, createdAt: new Date().toISOString() });
  return { ok: rows.length > 0, message: `${res.format} file: ${rows.length} reviews imported, ${res.skipped} skipped.`, problems: res.errors.slice(0, 20) };
};
const plans = () => ({ plan: db.plan, subscription: db.plan === "pro" ? { id: "1", name: "BrainBox Pro Annual" } : null, test: false, aiReady: false });
const planAct = async ({ request }: { request: Request }) => { const f = await request.formData(); if (f.get("intent") === "upgrade") db.plan = "pro"; if (f.get("intent") === "cancel") db.plan = "free"; return null; };
const realFetch = window.fetch.bind(window);
window.fetch = async (u, o) => (String(u).startsWith("/app/export") ? new Response(buildSampleCsv(["dusk-mug", "linen-apron"])) : realFetch(u, o));

const NAV = [["/app", "Home"], ["/app/reviews", "Reviews"], ["/app/requests", "Review requests"], ["/app/import", "Import & export"], ["/app/plans", "Plans"]];
function Shell() {
  const loc = useLocation(), go = useNavigate(), again = useRevalidator(), [toast, setToast] = useState<{ m: string; e?: boolean } | null>(null), [full, setFull] = useState(true), [k, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => { scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => { let t: any; const on = (e: any) => { setToast(e.detail); clearTimeout(t); t = setTimeout(() => setToast(null), 2600); }; addEventListener("toast", on); return () => removeEventListener("toast", on); }, []);
  // Shopify's own link elements navigate through the admin; here they use the router.
  useEffect(() => { const on = (e: MouseEvent) => { for (const el of e.composedPath() as HTMLElement[]) { const h = el.getAttribute?.("href"); if (h?.startsWith("/app")) { e.preventDefault(); go(h); return; } if (h === "#") { e.preventDefault(); dispatchEvent(new CustomEvent("toast", { detail: { m: "In the real app this opens your theme editor" } })); return; } } }; addEventListener("click", on, true); return () => removeEventListener("click", on, true); }, [go]);
  return (
    <div className="shell">
      <aside><b>BrainBox Reviews</b><span>Preview with sample data</span><nav>{NAV.map(([h, l]) => <button key={h} aria-current={(h === "/app" ? loc.pathname === h : loc.pathname.startsWith(h)) || undefined} onClick={() => go(h)}>{l}</button>)}</nav>
        <div className="tools"><button onClick={() => { arrive(k); bump(); dispatchEvent(new Event("focus")); }}>Send a new review</button><button onClick={() => { fill(!full); setFull(!full); again.revalidate(); bump(); dispatchEvent(new Event("focus")); }}>{full ? "See a brand new store" : "See a busy store"}</button></div></aside>
      <main key={`${full}`}><Outlet /></main>
      {toast && <div className={`toast${toast.e ? " bad" : ""}`} role="status">{toast.m}</div>}
    </div>
  );
}
const router = createHashRouter([{ element: <Shell />, children: [
  { path: "/app", loader: home, element: <Home /> },
  { path: "/app/pulse", loader: () => ({ total: db.reviews.length }) },
  { path: "/app/reviews", loader: reviews, action: act as any, element: <Reviews /> },
  { path: "/app/reviews/:id", loader: one, action: oneAct, element: <Review /> },
  { path: "/app/requests", loader: requests, action: reqAct as any, element: <Requests /> },
  { path: "/app/import", loader: () => ({ pro: false, appUrl: "", storeUrl: "", keyHint: null, jobs: [...db.jobs] }), action: importAct as any, element: <Import /> },
  { path: "/app/plans", loader: plans, action: planAct as any, element: <Plans /> },
  { path: "*", loader: () => { location.hash = "#/app"; return null; }, element: null },
] }]);
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
