// The private dashboard: counting visits, and keeping everybody else out. Needs DATABASE_URL pointing
// at a throwaway Postgres with migrations applied. Run: npm run test:db
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";

process.env.SHOPIFY_API_KEY ||= "test";
process.env.SHOPIFY_API_SECRET ||= "test-secret";
process.env.SHOPIFY_APP_URL ||= "http://localhost";
const { scryptSync, randomBytes } = await import("node:crypto");
const hashed = (pw: string) => { const salt = randomBytes(16); return `scrypt:1024:8:1:${salt.toString("base64url")}:${scryptSync(pw, salt, 32, { N: 1024, r: 8, p: 1 }).toString("base64url")}`; };
process.env.ADMIN_PASSWORD_HASH = hashed("correct horse 9");

const { default: db } = await import("../app/db.server");
const { recordHit, tidyVisits, forgetStore, notePage } = await import("../app/models/visits.server");
const { dashboard } = await import("../app/models/dashboard.server");
const { network, plain, readAgent, readSource, countryName } = await import("../app/lib/visitor");
const auth = await import("../app/lib/admin-auth.server");

beforeEach(async () => {
  for (const t of ["SiteEvent", "SiteVisit", "AppEvent", "AdminSession", "AdminAttempt", "ReviewRequest", "Review", "ShopSettings"]) await db.$executeRawUnsafe(`delete from "${t}"`);
});
after(() => db.$disconnect());

const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
let last = 0;
const ip = () => `10.${(last >> 16) & 255}.${(last >> 8) & 255}.${++last & 255}`;
const hit = (over: Record<string, unknown> = {}, body: unknown = {}) =>
  recordHit({ ip: ip(), agent: PHONE, country: "NG", region: "LA", city: "Lagos", lat: 6.45, lon: 3.39, ...over, body: typeof body === "string" ? body : JSON.stringify({ page: "/", events: [{ type: "view", label: "Home" }], ...(body as object) }) });

test("reads browsers and sources", () => {
  assert.deepEqual(Object.values(readAgent(PHONE)), ["Phone", "iOS", "Safari", ""]);
  assert.equal(readAgent(PHONE + " musical_ly_38.1.0 BytedanceWebview").browser, "TikTok app");
  assert.equal(readAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131").browser, "Edge");
  assert.equal(readAgent("Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 Chrome/131 Safari/537.36").device, "Tablet");
  const own = /example\.com$/;
  assert.equal(readSource("tiktok", "https://www.google.com/", "", own), "TikTok");
  assert.equal(readSource("", "https://www.google.com.ng/search?q=secret", "", own), "Google");
  assert.equal(readSource("", "https://apps.shopify.com/brainbox-reviews", "", own), "Shopify App Store");
  assert.equal(readSource("", "https://shop.example.com/", "", own), "Direct");
  assert.equal(readSource("", "", "TikTok", own), "TikTok");
  assert.equal(readSource("", "javascript:alert(1)", "", own), "Direct");
  assert.equal(readSource("", "https://blog.some.site/post", "", own), "blog.some.site");
  assert.equal(network("2001:db8:1:2:aaaa::1"), network("2001:db8:1:2:bbbb:cccc::9"));
  assert.notEqual(network("2001:db8:1:2::1"), network("2001:db8:1:3::1"));
  assert.equal(network("::ffff:1.2.3.4"), "1.2.3.4");
  assert.equal(plain("a\u0000b\n\nc\u202E d", 10), "a b c d");
  assert.equal(countryName("NG"), "Nigeria");
  assert.equal(countryName("ZZZ"), "Unknown");
});

test("one person is one visit, and what they do adds up", async () => {
  const me = { ip: "102.89.1.1" };
  await Promise.all([1, 2, 3, 4].map(() => hit(me, { seconds: 5, scroll: 20 }))); // four at once
  await hit(me, { seconds: 7, scroll: 80, events: [{ type: "demo", label: "Look", detail: "Paper", ago: 2000 }, { type: "click", label: "Review the mug", place: "Demo" }] });
  await hit(me, { seconds: 1, scroll: 10, events: [{ type: "install", label: "Install free", place: "Top" }] });
  const all = await db.siteVisit.findMany({ include: { events: true } });
  assert.equal(all.length, 1);
  assert.deepEqual([all[0].pages, all[0].clicks, all[0].seconds, all[0].scroll, all[0].tried, all[0].install, all[0].events.length], [4, 2, 28, 80, true, true, 7]);
  assert.deepEqual([all[0].country, all[0].city, all[0].device], ["NG", "Lagos", "Phone"]);
  assert.ok(!JSON.stringify(all, (_, v) => (typeof v === "bigint" ? String(v) : v)).includes("102.89"), "the address isn't stored");
});

test("half an hour later it's a new visit by the same person, and across midnight it stays one", async () => {
  const me = { ip: "102.89.1.2" };
  await hit(me);
  await db.siteVisit.updateMany({ data: { lastAt: new Date(Date.now() - 31 * 60_000), startedAt: new Date(Date.now() - 40 * 60_000) } });
  await hit(me);
  const two = await db.siteVisit.findMany();
  assert.equal(two.length, 2);
  assert.equal(two[0].visitor, two[1].visitor);
});

test("robots, rubbish and floods are kept out", async () => {
  assert.equal(await hit({ agent: "Googlebot/2.1 (+http://www.google.com/bot.html)" }), "bot");
  assert.equal(await hit({ agent: "" }), "bot");
  assert.equal(await hit({}, "{not json"), "invalid");
  assert.equal(await hit({}, "null"), "invalid");
  assert.equal(await hit({}, { events: [{ type: "drop table", label: "x" }] }), "invalid");
  assert.equal(await hit({}, { events: Array(61).fill({ type: "click", label: "x" }) }), "invalid");
  assert.equal(await db.siteVisit.count(), 0);
  // Odd values are cut to size, never an error.
  assert.equal(await hit({ country: "<script>", city: "X".repeat(500), lat: NaN, lon: 9999 }, { scroll: "abc", seconds: -5, width: 1e9, events: [{ type: "click", label: "<img src=x onerror=alert(1)>\u0000".repeat(20), ago: -99 }] }), "ok");
  const v = await db.siteVisit.findFirstOrThrow({ include: { events: true } });
  assert.deepEqual([v.country, v.city?.length, v.lat, v.lon, v.scroll, v.seconds, v.width], [null, 80, null, null, 0, 0, 10000]);
  assert.equal(v.events[0].label.length <= 80, true);
  const one = { ip: "102.89.1.3" };
  const said = [];
  for (let i = 0; i < 95; i++) said.push(await hit(one, { events: Array(10).fill({ type: "click", label: "x" }) }));
  assert.equal(said.filter((x) => x === "limited").length, 5);
  assert.equal(await db.siteEvent.count({ where: { visit: { ip: undefined, clicks: { gt: 100 } } } as never }), 400, "a visit keeps 400 events at most");
});

test("old salts and visits are thrown away, and a deleted store loses its name", async () => {
  await hit();
  await db.siteSalt.create({ data: { day: "2020-01-01", salt: "old" } });
  await db.siteVisit.create({ data: { visitor: "x", startedAt: new Date("2020-01-01") } });
  await tidyVisits();
  assert.deepEqual((await db.siteSalt.findMany()).map((s) => s.day), [new Date().toISOString().slice(0, 10)]);
  assert.equal(await db.siteVisit.count(), 1);
  await db.appEvent.create({ data: { shop: "gone.myshopify.com", type: "installed" } });
  await forgetStore("gone.myshopify.com");
  assert.match((await db.appEvent.findFirstOrThrow()).shop, /^deleted-[a-f0-9]{8}$/);
});

test("the dashboard adds up, for every period and filter", async () => {
  for (const range of ["today", "7", "30", "all"] as const) assert.equal((await dashboard(range, "all", 1)).sum.visits, 0, `${range}, empty`);
  await hit({ country: "GB", city: "London", lat: 51.5, lon: -0.1 }, { tag: "tiktok" });
  await hit({}, { events: [{ type: "view", label: "Home" }, { type: "see", label: "Demo" }, { type: "demo", label: "Look", detail: "Paper" }, { type: "install", label: "Install free", place: "Top", ago: 5000 }] });
  await db.shopSettings.createMany({ data: [{ shop: "new.myshopify.com", shopName: "New" }, { shop: "brainbox001.myshopify.com", plan: "pro" }] });
  await db.appEvent.createMany({ data: [{ shop: "new.myshopify.com", type: "installed" }, { shop: "brainbox001.myshopify.com", type: "installed" }] });
  notePage("new.myshopify.com", new Request("https://x/app/reviews/abc123.data?_routes=x"));
  await new Promise((r) => setTimeout(r, 80));
  for (const range of ["today", "7", "30", "all"] as const) {
    const d = await dashboard(range, "all", 1);
    assert.deepEqual([d.sum.visitors, d.sum.sawDemo, d.sum.tried, d.sum.install, d.live], [2, 1, 1, 1, 2], range);
    assert.equal(d.chart.bars.reduce((t, b) => t + b.visitors, 0), 2, `${range}: the chart shows them all`);
    assert.deepEqual([d.app.joined, d.app.opened, d.app.active, d.app.pro], [1, 1, 1, 0], "the test store isn't counted");
    assert.equal(d.bySource.find((s) => s.name === "TikTok")?.visitors, 1);
    assert.equal(d.visits.rows.find((v) => v.install)?.joined?.shop, "new.myshopify.com");
  }
  assert.equal((await dashboard("7", "install", 1)).visits.total, 1);
  assert.equal((await dashboard("7", "all", 99)).visits.rows.length, 0);
  assert.equal((await dashboard("7", "all", 1)).stores[0].log.find((e) => e.type === "page")?.detail, "A review");
});

const ask = (from: string, password: string, cookies = "", extra: Record<string, string> = {}) =>
  auth.signIn(new Request("https://app.example/admin", { method: "POST", headers: { "x-forwarded-for": from, "user-agent": PHONE, cookie: cookies, ...extra } }), password);
const jar = (h: Headers) => h.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const enter = async (cookies: string) => auth.signedIn(new Request("https://app.example/admin", { headers: { cookie: cookies } }));

test("the right password lets in, and only until it changes, runs out or is revoked", async () => {
  const good = await ask("5.5.5.5", "correct horse 9");
  assert.ok(good.ok);
  for (const c of good.headers.getSetCookie()) assert.match(c, /^__Host-.*Path=\/;.*HttpOnly; Secure; SameSite=Strict$/);
  const cookies = jar(good.headers);
  assert.ok(await enter(cookies));
  assert.equal(await enter(""), null);
  assert.equal(await enter(cookies.replace(/(bb-admin=)(.)/, (_, a, c) => a + (c === "x" ? "y" : "x"))), null, "a changed cookie");
  assert.equal(await enter(`${cookies}; __Host-bb-admin=${"a".repeat(43)}`), null, "two cookies of the same name");
  const token = /bb-admin=([\w-]+)/.exec(cookies)![1];
  assert.equal(await db.adminSession.count({ where: { id: token } }), 0, "the cookie itself isn't stored");
  const old = process.env.ADMIN_PASSWORD_HASH;
  process.env.ADMIN_PASSWORD_HASH = hashed("another one 10");
  assert.equal(await enter(cookies), null, "a new password signs everybody out");
  process.env.ADMIN_PASSWORD_HASH = old;
  await db.adminSession.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
  assert.equal(await enter(cookies), null, "too old");
  for (const none of [undefined, "", "scrypt:1024:8:1::", "plain text"]) {
    if (none === undefined) delete process.env.ADMIN_PASSWORD_HASH; else process.env.ADMIN_PASSWORD_HASH = none;
    assert.equal(auth.adminReady(), false);
    const r = await ask("5.5.5.6", "");
    assert.equal(r.ok, false, "no password set never means everybody may enter");
  }
  process.env.ADMIN_PASSWORD_HASH = old;
});

test("guessing stops after five, also a hundred at once and with made-up addresses", async () => {
  const wrong = await Promise.all(Array.from({ length: 100 }, (_, i) => ask("6.6.6.6", `guess ${i}`)));
  assert.equal(wrong.filter((r) => !r.ok && r.status === 401).length, 5);
  assert.equal(wrong.filter((r) => !r.ok && r.status === 429).length, 95);
  // The right password doesn't help any more either, nor do headers that anyone can send.
  assert.equal((await ask("6.6.6.6", "correct horse 9")).ok, false);
  for (const fake of [{ "x-forwarded-for": "9.9.9.9, 6.6.6.6" }, { "x-bb-client-ip": "9.9.9.9" }, { "x-real-ip": "9.9.9.9" }, { "x-bb-ip": "9.9.9.9" }] as Record<string, string>[]) {
    const r = await ask("6.6.6.6", "correct horse 9", "", fake);
    assert.equal(r.ok, false, JSON.stringify(fake));
  }
  // After a quarter of an hour, five more. After fifteen in a day, no more that day.
  for (let round = 0; round < 2; round++) {
    await db.adminAttempt.updateMany({ data: { at: new Date(Date.now() - (2 - round) * 20 * 60_000) } });
    for (let i = 0; i < 6; i++) await ask("6.6.6.6", "nope");
  }
  await db.$executeRawUnsafe(`update "AdminAttempt" set "at" = "at" - interval '16 minutes'`);
  const after = await ask("6.6.6.6", "correct horse 9");
  assert.ok(!after.ok && after.status === 429 && /hours/.test(after.message), "locked for the day");
});

test("many addresses together are stopped too, but not the owner's own browser", async () => {
  const mine = await ask("7.7.7.7", "correct horse 9");
  assert.ok(mine.ok);
  const cookies = jar(mine.headers);
  let through = 0;
  for (let i = 0; i < 60; i++) { const r = await ask(`8.8.${i}.1`, "nope"); if (!r.ok && r.status === 401) through++; }
  assert.equal(through, 40);
  assert.equal((await ask("9.1.1.1", "correct horse 9")).ok, false, "a new browser has to wait");
  assert.equal((await ask("9.1.1.2", "correct horse 9", cookies)).ok, true, "the owner's doesn't");
  const forged = cookies.replace(/(bb-browser=)[^;.]+/, `$1${Buffer.from('{"admin":"x"}').toString("base64url")}`);
  assert.equal((await ask("9.1.1.3", "correct horse 9", forged)).ok, false, "a made-up browser cookie is worth nothing");
  for (let i = 0; i < 7; i++) await ask(`9.2.2.${i}`, "nope", cookies);
  assert.equal((await ask("9.2.2.9", "correct horse 9", cookies)).ok, false, "a stolen browser cookie gives five tries, not more");
});

test("forms on other websites are refused", () => {
  const from = (origin?: string) => auth.sameSite(new Request("https://app.example/admin", { method: "POST", headers: { host: "app.example", ...(origin ? { origin } : {}) } }));
  assert.deepEqual([from("https://app.example"), from("https://evil.example"), from("null"), from()], [true, false, false, false]);
});
