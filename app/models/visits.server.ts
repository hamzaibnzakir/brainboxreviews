import { createHash, randomBytes } from "node:crypto";
import { isbot } from "isbot";
import { z } from "zod";
import db from "../db.server";
import { rateLimited } from "../lib/rate-limit.server";
import { network, plain, readAgent, readSource } from "../lib/visitor";

// Visits to our own website, sent by landing/hi.js through landing/api/hi.js.
// No cookies and nothing stored in the visitor's browser: a visitor is recognised by a hash of their
// address and browser with a random salt. The salt is thrown away after a day, and then nobody can
// tell who it was, or whether they came back. The address itself is never stored.

const VISIT_GAP = 30 * 60_000;
const MAX_EVENTS = 400;
/** In total, so a flood can't fill the database. */
const PER_MINUTE = 1500;
const OWN = /(^|\.)brainboxecomlab\.com$|\.vercel\.app$|^localhost$/;
export const TYPES = ["view", "see", "click", "install", "demo", "csv", "faq", "error"] as const;

const text = (max: number) => z.unknown().transform((v) => plain(v, max));
const whole = (max: number) => z.unknown().transform((v) => Math.min(max, Math.max(0, Math.round(Number(v)) || 0)));
const Body = z.object({
  page: text(120),
  from: text(300).optional(),
  tag: text(60).optional(),
  campaign: text(80).optional(),
  lang: text(12).optional(),
  width: whole(10_000).optional(),
  scroll: whole(100).optional(),
  seconds: whole(600).optional(),
  events: z
    .array(z.object({ type: z.enum(TYPES), label: text(80), place: text(40).optional(), detail: text(120).optional(), ago: whole(600_000).optional() }))
    .max(60)
    .default([]),
});

export interface Hit {
  ip: string;
  agent: string;
  country?: string;
  region?: string;
  city?: string;
  lat?: number;
  lon?: number;
  body: string;
}

const day = (at = Date.now()) => new Date(at).toISOString().slice(0, 10);
const salts = new Map<string, string>();
async function saltFor(d: string, make: boolean) {
  const known = salts.get(d);
  if (known) return known;
  if (make) await db.siteSalt.createMany({ data: [{ day: d, salt: randomBytes(32).toString("base64url") }], skipDuplicates: true });
  const row = await db.siteSalt.findUnique({ where: { day: d } });
  if (row) salts.set(d, row.salt);
  if (salts.size > 3) salts.delete([...salts.keys()].sort()[0]);
  return row?.salt ?? null;
}

/** Messages of one visitor are handled one after the other, so two at once can't start two visits. */
const lines = new Map<string, Promise<unknown>>();
function inLine<T>(key: string, job: () => Promise<T>): Promise<T> {
  const run = (lines.get(key) ?? Promise.resolve()).then(job, job);
  const tail = run.catch(() => {});
  lines.set(key, tail);
  void tail.then(() => lines.get(key) === tail && lines.delete(key));
  return run;
}

/** Saves one message. Returns why it was left out, or "ok". */
export async function recordHit(hit: Hit): Promise<"ok" | "bot" | "limited" | "invalid"> {
  if (!hit.agent || isbot(hit.agent) || /headless/i.test(hit.agent)) return "bot";
  let json: unknown;
  try {
    json = JSON.parse(hit.body);
  } catch {
    return "invalid";
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return "invalid";
  const b = parsed.data;
  if (rateLimited("hi:all", PER_MINUTE, 60_000)) return "limited";

  const who = `${network(hit.ip)}|${hit.agent}`;
  const hash = (salt: string) => createHash("sha256").update(`${salt}|${who}`).digest("base64url").slice(0, 22);
  const visitor = hash((await saltFor(day(), true))!);
  if (rateLimited(`hi:${visitor}`, 90, 60_000)) return "limited";

  return inLine(visitor, async () => {
    const now = Date.now();
    // Just after midnight the visit may have started under yesterday's salt.
    const before = await saltFor(day(now - 864e5), false);
    const open = await db.siteVisit.findFirst({
      where: { visitor: { in: [visitor, ...(before ? [hash(before)] : [])] }, lastAt: { gt: new Date(now - VISIT_GAP) } },
      orderBy: { lastAt: "desc" },
      select: { id: true, _count: { select: { events: true } } },
    });
    const events = b.events.slice(0, Math.max(0, MAX_EVENTS - (open?._count.events ?? 0)));
    const some = (...types: string[]) => b.events.some((e) => types.includes(e.type));
    const add = {
      lastAt: new Date(now),
      pages: b.events.filter((e) => e.type === "view").length,
      clicks: b.events.filter((e) => e.type === "click" || e.type === "install").length,
    };
    let id = open?.id;
    if (id) {
      await db.siteVisit.update({
        where: { id },
        data: {
          lastAt: add.lastAt,
          seconds: { increment: b.seconds ?? 0 },
          pages: { increment: add.pages },
          clicks: { increment: add.clicks },
          ...(some("demo", "csv") ? { tried: true } : {}),
          ...(some("install") ? { install: true } : {}),
        },
      });
      if (b.scroll) await db.siteVisit.updateMany({ where: { id, scroll: { lt: b.scroll } }, data: { scroll: b.scroll } });
    } else {
      const ua = readAgent(hit.agent);
      const code = plain(hit.country, 2).toUpperCase();
      const real = (v?: number, max = 180) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max ? v : null);
      id = (
        await db.siteVisit.create({
          data: {
            ...add,
            visitor,
            startedAt: new Date(now - Math.max(0, ...b.events.map((e) => e.ago ?? 0))),
            seconds: b.seconds ?? 0,
            scroll: b.scroll ?? 0,
            tried: some("demo", "csv"),
            install: some("install"),
            landing: b.page || "/",
            source: readSource(b.tag ?? "", b.from ?? "", ua.app, OWN),
            campaign: b.campaign || null,
            country: /^[A-Z]{2}$/.test(code) ? code : null,
            region: plain(hit.region, 60) || null,
            city: plain(hit.city, 80) || null,
            lat: real(hit.lat, 90),
            lon: real(hit.lon),
            device: ua.device,
            os: ua.os,
            browser: ua.browser,
            language: b.lang || null,
            width: b.width || null,
          },
          select: { id: true },
        })
      ).id;
    }
    if (events.length) {
      await db.siteEvent.createMany({
        data: events.map((e) => ({ visitId: id, at: new Date(now - (e.ago ?? 0)), type: e.type, label: e.label, place: e.place ?? "", detail: e.detail ?? "" })),
      });
    }
    return "ok" as const;
  });
}

/** Runs with the background jobs: forgets old salts, and visits after 13 months. */
export async function tidyVisits() {
  salts.clear();
  await db.siteSalt.deleteMany({ where: { day: { lt: day(Date.now() - 864e5) } } });
  await db.siteVisit.deleteMany({ where: { startedAt: { lt: new Date(Date.now() - 396 * 864e5) } } });
  await db.adminSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.adminAttempt.deleteMany({ where: { at: { lt: new Date(Date.now() - 90 * 864e5) } } });
}

// ---------------------------------------------------------------- what stores do in the app

const PAGES: Record<string, string> = { "": "Home", reviews: "Reviews", widgets: "Widgets", questions: "Questions", requests: "Review requests", import: "Import & export", groups: "Product groups", integrations: "Integrations", settings: "Settings", plans: "Plans" };

/** Never in the way of the request it describes: a failure is only logged. */
export function noteApp(shop: string, type: string, detail = "") {
  void db.appEvent.create({ data: { shop, type, detail: plain(detail, 80) } }).catch((error) => console.error("[activity]", String(error).slice(0, 200)));
}

/** Called for every signed-in admin request. A page counts once per ten minutes. */
export function notePage(shop: string, request: Request) {
  try {
    if (request.method !== "GET") return;
    const parts = new URL(request.url).pathname.replace(/(\/_\.data|\/_root\.data|\.data)$/, "").split("/").filter(Boolean);
    if (parts[0] !== "app") return;
    const page = PAGES[parts[1] ?? ""];
    if (!page) return;
    const name = parts[1] === "reviews" && parts[2] ? "A review" : page;
    if (!rateLimited(`page:${shop}:${name}`, 1, 10 * 60_000)) noteApp(shop, "page", name);
  } catch {
    // Not worth failing a page for.
  }
}

/** shop/redact: the numbers may stay, the store's name may not. */
export async function forgetStore(shop: string) {
  await db.appEvent.updateMany({ where: { shop }, data: { shop: `deleted-${createHash("sha256").update(randomBytes(16)).digest("hex").slice(0, 8)}` } });
}
