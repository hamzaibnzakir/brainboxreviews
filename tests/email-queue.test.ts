// What happens to review emails when things break. Needs DATABASE_URL pointing at a throwaway
// Postgres with migrations applied. Run: npm run test:db
import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";

process.env.SHOPIFY_API_KEY ||= "test";
process.env.SHOPIFY_API_SECRET ||= "test-secret";
process.env.SHOPIFY_APP_URL ||= "http://localhost";
process.env.EMAIL_DAILY_LIMIT = "100000";
process.env.BREVO_API_KEY = "test-key";
process.env.EMAIL_FROM_ADDRESS = "reviews@example.com";

/** A stand-in for Brevo: remembers what it accepted, and drops repeats of the same key as Brevo does. */
type Mode = "ok" | "500" | "429" | "401" | "bad-json" | "refused-connection" | "accept-then-drop" | "bad-address" | "bad-sender" | "silent";
let mode: Mode = "ok";
let accepted: Array<{ to: string; key: string; subject: string }> = [];
let calls = 0;
const reply = (status: number, body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  if (!String(url).includes("api.brevo.com")) throw new Error(`unexpected call to ${url}`);
  calls++;
  assert.ok(init?.signal, "every call has a time limit");
  const mail = JSON.parse(String(init?.body));
  const to = mail.to[0].email, key = mail.headers.idempotencyKey as string;
  if (mode === "500") return reply(500, "oops");
  if (mode === "429") return reply(429, { code: "too_many_requests" });
  if (mode === "401") return reply(401, { code: "unauthorized", message: "unrecognised IP address" });
  if (mode === "refused-connection") throw new TypeError("fetch failed");
  if (mode === "bad-sender" && mail.sender.name === "Odd") return reply(400, { code: "invalid_parameter", message: "sender name is not valid" });
  if (mode === "silent") throw new DOMException("The operation timed out", "TimeoutError");
  if (mode === "bad-address" && to.startsWith("bad")) return reply(400, { code: "invalid_parameter", message: "email is not valid in to" });
  if (accepted.some((a) => a.key === key)) return reply(400, { code: "duplicate_parameter", message: "Email for the idempotency key has already been processed" });
  accepted.push({ to, key, subject: mail.subject });
  if (mode === "accept-then-drop") throw new DOMException("The operation timed out", "TimeoutError");
  return mode === "bad-json" ? reply(201, "<html>") : reply(201, { messageId: "x" });
}) as typeof fetch;

const { default: db } = await import("../app/db.server");
const { scheduleFromOrder, processDueRequests, sendRequestNow } = await import("../app/models/requests.server");
const { getSettings } = await import("../app/models/shop.server");
const { optOut, emailHash } = await import("../app/lib/unsubscribe.server");
const { runBackgroundJobs } = await import("../app/lib/scheduler.server");

const A = "queue-a.myshopify.com", B = "queue-b.myshopify.com";
const log = { error: console.error, warn: console.warn };
async function wipe() {
  await db.reviewRequest.deleteMany({});
  await db.emailOptOut.deleteMany({});
  await db.review.deleteMany({ where: { shop: { in: [A, B] } } });
  await db.shopSettings.deleteMany({});
  await db.emailDay.deleteMany({});
}
before(() => { console.error = console.warn = () => {}; });
beforeEach(async () => {
  await wipe();
  mode = "ok"; accepted = []; calls = 0;
  const { sendEmail } = await import("../app/lib/email.server");
  await sendEmail({ to: "reset@example.com", subject: "", html: "", text: "", key: `reset${Math.random()}` }); // ends a pause left by an earlier test
  accepted = []; calls = 0;
  for (const shop of [A, B]) await db.shopSettings.create({ data: { shop, plan: "pro", shopName: shop, requestDelayDays: 0 } });
});
after(async () => { await wipe(); await db.$disconnect(); Object.assign(console, log); });

let n = 0;
const order = (to = `buyer${++n}@example.com`) => ({ id: 9000 + ++n, name: `#${n}`, email: to, line_items: [{ product_id: 5, title: "Tee" }] });
const past = new Date(Date.now() - 60_000);
/** Pretend the waiting time is over. */
const fastForward = () => db.reviewRequest.updateMany({ where: { status: "scheduled" }, data: { sendAt: past } });
const statuses = async () => (await db.reviewRequest.findMany({ orderBy: { createdAt: "asc" } })).map((r) => r.status);

test("a new store's first requests can all arrive at once", async () => {
  await db.shopSettings.deleteMany({});
  const rows = await Promise.all(Array.from({ length: 25 }, () => getSettings("brand-new.myshopify.com")));
  assert.equal(new Set(rows.map((r) => r.shop)).size, 1);
});

test("the same order webhook many times at once makes one email", async () => {
  const o = order();
  await Promise.all(Array.from({ length: 10 }, () => scheduleFromOrder(A, o)));
  await processDueRequests();
  assert.equal(accepted.length, 1);
});

for (const trouble of ["500", "429", "refused-connection"] as Mode[]) {
  test(`provider trouble (${trouble}): nothing is lost, everything goes out once`, async () => {
    for (let i = 0; i < 5; i++) await scheduleFromOrder(i % 2 ? A : B, order());
    mode = trouble;
    await processDueRequests();
    assert.deepEqual(new Set(await statuses()), new Set(["scheduled"]), "still in the queue");
    const row = await db.reviewRequest.findFirstOrThrow();
    assert.equal(row.attempts, 1);
    assert.ok(row.sendAt > new Date(), "waits before the next try");
    mode = "ok";
    await processDueRequests();
    assert.equal(accepted.length, 0, "not before its time");
    await fastForward();
    await processDueRequests();
    assert.equal(accepted.length, 5);
    assert.deepEqual(new Set(await statuses()), new Set(["sent"]));
    assert.equal((await db.reviewRequest.findFirstOrThrow()).attempts, 0);
    assert.equal((await db.emailDay.findFirstOrThrow()).count, 5, "failed tries gave their allowance back");
  });
}

test("our key or account is blocked: stops at the first email, uses up no tries, then continues", async () => {
  for (let i = 0; i < 6; i++) await scheduleFromOrder(A, order());
  mode = "401";
  await processDueRequests();
  await processDueRequests();
  assert.equal(calls, 1, "Brevo isn't hammered");
  assert.ok((await db.reviewRequest.findMany()).every((r) => r.status === "scheduled" && r.attempts === 0));
  mode = "ok";
  assert.equal(await sendRequestNow(A, (await db.reviewRequest.findFirstOrThrow()).id), "sent");
  await processDueRequests();
  assert.equal(accepted.length, 6);
});

test("one bad address doesn't touch the others and isn't tried forever", async () => {
  await scheduleFromOrder(A, order("bad@example.com"));
  await scheduleFromOrder(A, order());
  mode = "bad-address";
  await processDueRequests();
  assert.equal(accepted.length, 1);
  const bad = await db.reviewRequest.findFirstOrThrow({ where: { customerEmail: "bad@example.com" } });
  assert.equal(bad.status, "failed");
  assert.doesNotMatch(bad.lastError ?? "", /Brevo|\{/, "merchants see plain words");
});

test("Brevo took the email but its answer never came: the customer gets one, not two", async () => {
  await scheduleFromOrder(A, order());
  mode = "accept-then-drop";
  await processDueRequests();
  assert.deepEqual(await statuses(), ["scheduled"]);
  mode = "ok";
  await fastForward();
  await processDueRequests();
  assert.equal(accepted.length, 1);
  assert.deepEqual(await statuses(), ["sent"]);
});

test("an accepted email with an unreadable answer counts as sent", async () => {
  await scheduleFromOrder(A, order());
  mode = "bad-json";
  await processDueRequests();
  assert.deepEqual(await statuses(), ["sent"]);
});

test("server killed while sending: the email is picked up again after a few minutes", async () => {
  await scheduleFromOrder(A, order());
  await db.reviewRequest.updateMany({ data: { status: "sending", claimedAt: new Date() } });
  await processDueRequests();
  assert.equal(accepted.length, 0, "it could still be on its way");
  await db.reviewRequest.updateMany({ data: { claimedAt: new Date(Date.now() - 4 * 60_000) } });
  await processDueRequests();
  assert.equal(accepted.length, 1);
  // The same for a reminder.
  await db.reviewRequest.updateMany({ data: { status: "sending", remindAt: past, claimedAt: new Date(Date.now() - 4 * 60_000) } });
  await processDueRequests();
  assert.equal(accepted.length, 2);
  assert.match(accepted[1].subject, /^Reminder/);
  assert.deepEqual(await statuses(), ["reminded"]);
});

test("gives up after a week of tries, and the merchant can still send it by hand", async () => {
  await scheduleFromOrder(A, order());
  mode = "500";
  for (let i = 0; i < 12; i++) { await fastForward(); await processDueRequests(); }
  const row = await db.reviewRequest.findFirstOrThrow();
  assert.equal(row.status, "failed");
  assert.equal(calls, 8);
  mode = "ok";
  assert.equal(await sendRequestNow(A, row.id), "sent");
});

test("a store with a long queue doesn't hold up the others", async () => {
  for (let i = 0; i < 90; i++) await scheduleFromOrder(A, order(`a${i}@example.com`));
  await scheduleFromOrder(B, order("b@example.com"));
  await db.reviewRequest.updateMany({ where: { shop: A }, data: { sendAt: new Date(Date.now() - 9e6) } });
  await processDueRequests();
  assert.ok(accepted.findIndex((m) => m.to === "b@example.com") < 3, "store B is served right away");
  await processDueRequests();
  await processDueRequests();
  assert.equal(accepted.length, 91);
  assert.equal(new Set(accepted.map((m) => m.to)).size, 91);
});

test("two servers and an impatient merchant at once: still one email each", async () => {
  for (let i = 0; i < 12; i++) await scheduleFromOrder(A, order());
  const id = (await db.reviewRequest.findFirstOrThrow()).id;
  await Promise.all([processDueRequests(), processDueRequests(), sendRequestNow(A, id), sendRequestNow(A, id)]);
  assert.equal(new Set(accepted.map((m) => m.to)).size, 12);
  assert.equal(accepted.length, 12);
});

test("someone who unsubscribed after the order gets nothing", async () => {
  await scheduleFromOrder(A, order("gone@example.com"));
  await Promise.all([1, 2, 3].map(() => optOut(A, emailHash("gone@example.com"))));
  await processDueRequests();
  assert.equal(accepted.length, 0);
});

test("a broken import doesn't stop the emails", async () => {
  await scheduleFromOrder(A, order());
  await db.importJob.create({ data: { shop: A, type: "nonsense", options: "{not json", status: "queued" } });
  await runBackgroundJobs();
  assert.equal(accepted.length, 1);
  await db.importJob.deleteMany({});
});

test("one store's odd sender name doesn't stop the other stores", async () => {
  await db.shopSettings.update({ where: { shop: A }, data: { emailSenderName: "Odd" } });
  await scheduleFromOrder(A, order());
  for (let i = 0; i < 5; i++) await scheduleFromOrder(B, order());
  mode = "bad-sender";
  await processDueRequests();
  assert.equal(accepted.length, 5);
  const odd = await db.reviewRequest.findFirstOrThrow({ where: { shop: A } });
  assert.deepEqual([odd.status, odd.attempts], ["scheduled", 1]);
  // A name with nothing usable in it falls back to ours.
  await db.shopSettings.update({ where: { shop: A }, data: { emailSenderName: "<>" } });
  await fastForward();
  await processDueRequests();
  assert.equal(accepted.length, 6);
});

test("a long network outage loses nothing", async () => {
  for (let i = 0; i < 4; i++) await scheduleFromOrder(A, order());
  mode = "silent";
  for (let i = 0; i < 5; i++) { await fastForward(); await processDueRequests(); }
  assert.equal(await db.reviewRequest.count({ where: { status: "failed" } }), 0);
  mode = "ok";
  await fastForward();
  await processDueRequests();
  assert.equal(accepted.length, 4);
  assert.equal(await db.reviewRequest.count({ where: { status: "sent" } }), 4);
});

test("the first emails of a new day can all start at once", async () => {
  await db.shopSettings.update({ where: { shop: A }, data: { plan: "free", emailMonthKey: "2020-01-01", emailsSentThisMonth: 30 } });
  for (let i = 0; i < 8; i++) await scheduleFromOrder(A, order());
  const ids = (await db.reviewRequest.findMany()).map((r) => r.id);
  const outcomes = await Promise.all(ids.map((id) => sendRequestNow(A, id)));
  assert.deepEqual(new Set(outcomes), new Set(["sent"]));
  assert.equal((await db.shopSettings.findUniqueOrThrow({ where: { shop: A } })).emailsSentThisMonth, 8);
});
