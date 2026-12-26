// Database tests for the email limits. Needs DATABASE_URL pointing at a
// throwaway Postgres with migrations applied. Run: npm run test:db
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

process.env.SHOPIFY_API_KEY ||= "test";
process.env.SHOPIFY_API_SECRET ||= "test-secret";
process.env.SHOPIFY_APP_URL ||= "http://localhost";
process.env.EMAIL_DAILY_LIMIT = "12";
process.env.BREVO_API_KEY = "test-key";
process.env.EMAIL_FROM_ADDRESS = "reviews@example.com";

const sent: Array<{ to: string; html: string; subject: string }> = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
  if (String(url).includes("api.brevo.com")) {
    const body = JSON.parse(String(init?.body));
    sent.push({ to: body.to[0].email, html: body.htmlContent, subject: body.subject });
    return new Response(JSON.stringify({ messageId: "x" }), { status: 201 });
  }
  return realFetch(url, init);
}) as typeof fetch;

const { default: db } = await import("../app/db.server");
const { scheduleFromOrder, processDueRequests } = await import("../app/models/requests.server");

const FREE = "free-test.myshopify.com";
const PRO = "pro-test.myshopify.com";

async function wipe() {
  for (const shop of [FREE, PRO]) {
    await db.reviewRequest.deleteMany({ where: { shop } });
    await db.shopSettings.deleteMany({ where: { shop } });
  }
  await db.emailDay.deleteMany({});
}

before(async () => {
  await wipe();
  await db.shopSettings.create({ data: { shop: FREE, shopName: "Free Shop", requestDelayDays: 0 } });
  await db.shopSettings.create({ data: { shop: PRO, shopName: "Pro Shop", plan: "pro", requestDelayDays: 0 } });
});
after(async () => {
  await wipe();
  await db.$disconnect();
});

const order = (i: number) => ({
  id: 1000 + i,
  name: `#${1000 + i}`,
  email: `buyer${i}@example.com`,
  customer: { id: i, first_name: "Buyer" },
  line_items: [{ product_id: 555, title: "Test Tee" }],
});

test("free stores stop at 30 emails a day; Pro is first in line; the daily budget defers the rest", async () => {
  for (let i = 0; i < 12; i++) await scheduleFromOrder(FREE, order(i));
  for (let i = 0; i < 4; i++) await scheduleFromOrder(PRO, order(100 + i));
  // A repeat fulfillment webhook must not create a second request.
  await scheduleFromOrder(FREE, order(0));
  assert.equal(await db.reviewRequest.count({ where: { shop: FREE } }), 12);

  const first = await processDueRequests();
  // Budget 12: 4 Pro + 8 free sent, then the budget runs out.
  assert.equal(first.sent, 12);
  assert.equal(first.deferred, 1);
  const proSent = sent.filter((s) => /^buyer10\d@/.test(s.to)).length;
  assert.equal(proSent, 4, "all Pro emails go out before the budget runs out");

  // Watermark only in free stores' emails.
  const freeMail = sent.find((s) => s.to === "buyer0@example.com")!;
  const proMail = sent.find((s) => s.to === "buyer100@example.com")!;
  assert.match(freeMail.html, /BrainBox Reviews/);
  assert.doesNotMatch(proMail.html, /Powered by/i);
  assert.match(freeMail.html, /\/apps\/brainbox\/write\?token=/);

  // Next day: fresh budget. The free store has 2 of its 30 left, so the other 2 wait for tomorrow.
  await db.emailDay.deleteMany({});
  await db.shopSettings.update({ where: { shop: FREE }, data: { emailsSentThisMonth: 28 } });
  const second = await processDueRequests();
  assert.equal(second.sent, 2);
  assert.equal(second.queued, 2);
  const settings = await db.shopSettings.findUnique({ where: { shop: FREE } });
  assert.equal(settings?.emailsSentThisMonth, 30);
  const waiting = await db.reviewRequest.findFirst({ where: { shop: FREE, status: "scheduled" } });
  assert.match(waiting?.lastError ?? "", /goes out tomorrow/);
  assert.ok(waiting!.sendAt > new Date());
});
