import { Prisma } from "@prisma/client";
import db from "../db.server";
import { countryName } from "../lib/visitor";

// The numbers behind /admin. Days are days in Lagos, where the owner is (UTC+1 all year).

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const LAGOS = HOUR;
export const RANGES = { today: "Today", "7": "7 days", "30": "30 days", all: "All time" } as const;
export type Range = keyof typeof RANGES;
export const SHOW = { all: "Everyone", tried: "Tried the demo", install: "Clicked Install" } as const;
export type Show = keyof typeof SHOW;
const PER_PAGE = 30;

const midnight = (at: number) => Math.floor((at + LAGOS) / DAY) * DAY - LAGOS;
/** Our own test store and Shopify's review stores don't count as customers. */
const TEST = (process.env.ADMIN_TEST_SHOPS || "brainbox001.myshopify.com").split(",").map((s) => s.trim());
export const isTestStore = (shop: string) => shop.startsWith("app-review-") || TEST.includes(shop);

const N = Prisma.sql;
const people = N`count(distinct v."visitor")::int`;

async function totals(from: Date, to: Date) {
  const [[t], [saw]] = await Promise.all([
    db.$queryRaw<Array<{ visits: number; visitors: number; tried: number; install: number; seconds: number }>>(N`
      select count(*)::int visits, ${people} visitors,
        (count(distinct v."visitor") filter (where v."tried"))::int tried,
        (count(distinct v."visitor") filter (where v."install"))::int install,
        coalesce(percentile_cont(0.5) within group (order by v."seconds"), 0)::int seconds
      from "SiteVisit" v where v."startedAt" >= ${from} and v."startedAt" < ${to}`),
    db.$queryRaw<Array<{ n: number }>>(N`
      select ${people} n from "SiteVisit" v where v."startedAt" >= ${from} and v."startedAt" < ${to}
        and exists (select 1 from "SiteEvent" e where e."visitId" = v."id" and e."type" = 'see' and e."label" = 'Demo')`),
  ]);
  return { ...t, sawDemo: saw.n };
}

/** Groups by a column of the visit. `by` is always one of our own column names. */
const grouped = (by: "source" | "device" | "browser" | "os" | "country", from: Date, to: Date, take = 12) => {
  const col = Prisma.raw(`v."${by}"`);
  return db.$queryRaw<Array<{ name: string | null; visitors: number; tried: number; install: number }>>(N`
    select ${col} as name, ${people} visitors,
      (count(distinct v."visitor") filter (where v."tried"))::int tried,
      (count(distinct v."visitor") filter (where v."install"))::int install
    from "SiteVisit" v where v."startedAt" >= ${from} and v."startedAt" < ${to}
    group by 1 order by 2 desc, 1 limit ${take}`);
};

async function series(range: Range, start: number, now: number) {
  const step = range === "today" ? HOUR : now - start > 120 * DAY ? 30 * DAY : DAY;
  const rows = await db.$queryRaw<Array<{ slot: number; visitors: number; install: number }>>(N`
    select floor((extract(epoch from v."startedAt") * 1000 - ${start}::float8) / ${step}::float8)::int slot, ${people} visitors,
      (count(distinct v."visitor") filter (where v."install"))::int install
    from "SiteVisit" v where v."startedAt" >= ${new Date(start)} group by 1`);
  const slots = range === "today" ? 24 : Math.max(1, Math.ceil((now - start) / step));
  const at = new Map(rows.map((r) => [r.slot, r]));
  return {
    unit: step === HOUR ? ("hour" as const) : step === DAY ? ("day" as const) : ("month" as const),
    bars: Array.from({ length: slots }, (_, i) => ({ at: start + i * step, visitors: at.get(i)?.visitors ?? 0, install: at.get(i)?.install ?? 0, later: start + i * step > now })),
  };
}

const events = (types: string[], from: Date, to: Date, take: number) =>
  db.$queryRaw<Array<{ type: string; label: string; place: string; detail: string; times: number; visitors: number }>>(N`
    select e."type", e."label", e."place", ${types.includes("demo") ? N`e."detail"` : N`''::text`} as detail, count(*)::int times, ${people} visitors
    from "SiteEvent" e join "SiteVisit" v on v."id" = e."visitId"
    where e."at" >= ${from} and e."at" < ${to} and e."type" in (${Prisma.join(types)})
    group by 1, 2, 3, 4 order by 6 desc, 5 desc, 2 limit ${take}`);

async function visits(show: Show, page: number, from: Date) {
  const where: Prisma.SiteVisitWhereInput = { startedAt: { gte: from }, ...(show === "tried" ? { tried: true } : show === "install" ? { install: true } : {}) };
  const [total, rows] = await Promise.all([
    db.siteVisit.count({ where }),
    db.siteVisit.findMany({
      where,
      orderBy: { startedAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { events: { orderBy: [{ at: "asc" }, { id: "asc" }], take: 120 } },
    }),
  ]);
  // A store that joined within an hour after somebody clicked Install.
  const clicks = rows.flatMap((v) => v.events.filter((e) => e.type === "install").map((e) => ({ id: v.id, at: e.at.getTime() })));
  const joined = clicks.length
    ? await db.appEvent.findMany({
        where: { type: { in: ["installed", "returned"] }, at: { gt: new Date(Math.min(...clicks.map((c) => c.at))), lt: new Date(Math.max(...clicks.map((c) => c.at)) + HOUR) } },
        orderBy: { at: "asc" },
      })
    : [];
  return {
    total,
    pages: Math.max(1, Math.ceil(total / PER_PAGE)),
    page,
    rows: rows.map((v) => {
      const click = clicks.find((c) => c.id === v.id);
      const store = click && joined.find((j) => !isTestStore(j.shop) && j.at.getTime() > click.at && j.at.getTime() < click.at + HOUR);
      return {
        id: v.id,
        at: v.startedAt.getTime(),
        live: Date.now() - v.lastAt.getTime() < 5 * 60_000,
        country: v.country,
        place: [v.city, countryName(v.country)].filter(Boolean).join(", "),
        source: v.source,
        campaign: v.campaign,
        device: v.device,
        browser: v.browser,
        os: v.os,
        language: v.language,
        width: v.width,
        landing: v.landing,
        seconds: v.seconds,
        scroll: v.scroll,
        clicks: v.clicks,
        tried: v.tried,
        install: v.install,
        joined: store ? { shop: store.shop, minutes: Math.max(1, Math.round((store.at.getTime() - click.at) / 60_000)) } : null,
        events: v.events.map((e) => ({ id: String(e.id), at: e.at.getTime(), type: e.type, label: e.label, place: e.place, detail: e.detail })),
      };
    }),
  };
}

async function stores() {
  const [settings, log, reviews, emails] = await Promise.all([
    db.shopSettings.findMany({ select: { shop: true, shopName: true, plan: true, installedAt: true, uninstalledAt: true } }),
    db.$queryRaw<Array<{ shop: string; first: Date; last: Date | null; pages: number }>>(N`
      select "shop", min("at") filter (where "type" in ('installed', 'returned')) as first, max("at") filter (where "type" = 'page') as last,
        (count(*) filter (where "type" = 'page'))::int pages from "AppEvent" group by 1`),
    db.$queryRaw<Array<{ shop: string; own: number; imported: number }>>(N`
      select "shop", (count(*) filter (where "source" in ('web', 'email', 'website')))::int own, (count(*) filter (where "source" not in ('web', 'email', 'website')))::int imported from "Review" group by 1`),
    db.$queryRaw<Array<{ shop: string; sent: number; waiting: number; failed: number }>>(N`
      select "shop", (count(*) filter (where "sentAt" is not null))::int sent, (count(*) filter (where "status" = 'scheduled'))::int waiting, (count(*) filter (where "status" = 'failed'))::int failed from "ReviewRequest" group by 1`),
  ]);
  const recent = await db.appEvent.findMany({ where: { shop: { in: settings.map((s) => s.shop) } }, orderBy: { id: "desc" }, take: 600 });
  const by = <T extends { shop: string }>(list: T[]) => new Map(list.map((x) => [x.shop, x]));
  const [L, R, E] = [by(log), by(reviews), by(emails)];
  return settings
    .map((s) => ({
      shop: s.shop,
      name: s.shopName || s.shop.replace(".myshopify.com", ""),
      test: isTestStore(s.shop),
      pro: s.plan === "pro",
      gone: s.uninstalledAt?.getTime() ?? null,
      joined: (L.get(s.shop)?.first ?? s.installedAt).getTime(),
      last: L.get(s.shop)?.last?.getTime() ?? null,
      pages: L.get(s.shop)?.pages ?? 0,
      own: R.get(s.shop)?.own ?? 0,
      imported: R.get(s.shop)?.imported ?? 0,
      sent: E.get(s.shop)?.sent ?? 0,
      waiting: E.get(s.shop)?.waiting ?? 0,
      failed: E.get(s.shop)?.failed ?? 0,
      log: recent.filter((e) => e.shop === s.shop).slice(0, 25).map((e) => ({ id: String(e.id), at: e.at.getTime(), type: e.type, detail: e.detail })),
    }))
    .sort((a, b) => Number(a.test) - Number(b.test) || b.joined - a.joined);
}

export async function dashboard(range: Range, show: Show, page: number) {
  const now = Date.now();
  let start = range === "today" ? midnight(now) : midnight(now) - (Number(range) - 1) * DAY;
  if (range === "all") {
    const first = await db.siteVisit.findFirst({ orderBy: { startedAt: "asc" }, select: { startedAt: true } });
    start = midnight(first?.startedAt.getTime() ?? now);
  }
  const [from, to] = [new Date(start), new Date(now + 1000)];
  // The same stretch of time just before, for "up from".
  const length = range === "today" ? DAY : now - start;
  const [now5, sum, before, chart, bySource, byCountry, byDevice, byBrowser, cities, dots, clicked, demo, seen, faq, broken, list, shops, latest] = await Promise.all([
    db.siteVisit.count({ where: { lastAt: { gt: new Date(now - 5 * 60_000) } } }),
    totals(from, to),
    range === "all" ? null : totals(new Date(start - length), new Date(range === "today" ? now - DAY : start)),
    series(range, start, now),
    grouped("source", from, to),
    grouped("country", from, to),
    grouped("device", from, to),
    grouped("browser", from, to, 8),
    db.$queryRaw<Array<{ city: string; country: string | null; visitors: number }>>(N`
      select v."city", v."country", ${people} visitors from "SiteVisit" v where v."startedAt" >= ${from} and v."city" is not null group by 1, 2 order by 3 desc, 1 limit 10`),
    db.$queryRaw<Array<{ lat: number; lon: number; visitors: number; city: string | null }>>(N`
      select round(v."lat"::numeric, 0)::float8 lat, round(v."lon"::numeric, 0)::float8 lon, ${people} visitors, min(v."city") city
      from "SiteVisit" v where v."startedAt" >= ${from} and v."lat" is not null and v."lon" is not null group by 1, 2 order by 3 desc limit 300`),
    events(["click", "install"], from, to, 18),
    events(["demo", "csv"], from, to, 18),
    events(["see"], from, to, 14),
    events(["faq"], from, to, 8),
    events(["error"], from, to, 8),
    visits(show, page, from),
    stores(),
    db.appEvent.findMany({ where: { type: { in: ["installed", "returned"] }, at: { gte: from } }, select: { shop: true } }),
  ]);
  const real = shops.filter((s) => !s.test);
  // Stores whose data was deleted keep a made-up name, and still count as an install.
  const joinedNow = new Set(latest.map((e) => e.shop).filter((s) => !isTestStore(s)));
  const fresh = real.filter((s) => joinedNow.has(s.shop));
  return {
    range,
    show,
    now,
    live: now5,
    sum,
    before,
    chart,
    bySource: bySource.map((r) => ({ ...r, name: r.name ?? "Direct" })),
    byCountry: byCountry.map((r) => ({ ...r, code: r.name, name: countryName(r.name) })),
    byDevice: byDevice.map((r) => ({ ...r, name: r.name ?? "Other" })),
    byBrowser: byBrowser.map((r) => ({ ...r, name: r.name ?? "Other" })),
    cities,
    dots,
    clicked,
    demo,
    seen,
    faq,
    broken,
    visits: list,
    stores: shops,
    app: {
      joined: joinedNow.size,
      opened: fresh.filter((s) => s.pages > 0).length,
      reviews: fresh.filter((s) => s.own + s.imported > 0).length,
      pro: fresh.filter((s) => s.pro).length,
      active: real.filter((s) => !s.gone).length,
      activePro: real.filter((s) => !s.gone && s.pro).length,
      left: real.filter((s) => s.gone).length,
    },
  };
}
export type Dashboard = Awaited<ReturnType<typeof dashboard>>;
