// Pure-logic tests. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleWebhook, verifyWebhook } from "../app/lib/webhook.server";
import { parseCsv, toCsv } from "../app/lib/csv";
import { parseReviewsCsv, detectFormat } from "../app/lib/importers/csv-formats";
import { applyFilters, detectSource, parseDate } from "../app/lib/importers/types";
import { clean, containsProfanity, isEmail, looksLikeSpam } from "../app/lib/moderation";
import { parseAmazonReviews, parseJsonLdReviews, aliexpressProductId } from "../app/lib/importers/marketplaces.server";

process.env.SHOPIFY_API_SECRET ||= "unit-test-secret";

test("parseCsv handles BOM, quotes, newlines and semicolons", () => {
  assert.deepEqual(parseCsv('﻿a,b\n"x, y","he said ""hi""\nbye"\n'), [["a", "b"], ["x, y", 'he said "hi"\nbye']]);
  assert.deepEqual(parseCsv("a;b\r\n1;2\r\n"), [["a", "b"], ["1", "2"]]);
});

test("toCsv escapes and blocks spreadsheet formulas", () => {
  const out = toCsv([["=SUM(A1)", "a,b", 'q"q', null, 5]]);
  assert.ok(!out.startsWith("="), out);
  assert.match(out, /"a,b"/);
  assert.match(out, /"q""q"/);
  assert.deepEqual(parseCsv(toCsv([["x", "multi\nline"]]))[0], ["x", "multi\nline"]);
});

test("Judge.me export is detected and mapped", () => {
  const csv = [
    "title,body,rating,review_date,source,curated,reviewer_name,reviewer_email,product_id,product_handle,reply,picture_urls",
    'Great,"Love it, fits well",5,2025-03-01,web,ok,Jane,JANE@x.com,123,tee,Thanks!,https://a.com/1.jpg,https://a.com/2.jpg',
    "Meh,,0,2025-03-01,web,ok,Bob,b@x.com,123,tee,,",
  ].join("\n");
  const r = parseReviewsCsv(csv);
  assert.equal(r.format, "Judge.me");
  assert.equal(r.rows.length, 1);
  assert.equal(r.skipped, 1);
  const row = r.rows[0];
  assert.equal(row.rating, 5);
  assert.equal(row.authorEmail, "jane@x.com");
  assert.equal(row.productId, "123");
  assert.equal(row.reply, "Thanks!");
  assert.ok((row.media?.length ?? 0) >= 1);
});

test("CSV without required columns explains what's missing", () => {
  const r = parseReviewsCsv("foo,bar\n1,2\n");
  assert.equal(r.rows.length, 0);
  assert.ok(r.errors.some((e) => /rating/.test(e)));
});

test("skipUnpublished drops hidden reviews", () => {
  const csv = "product_handle,rating,body,status\ntee,5,Nice,published\ntee,4,Hidden one,unpublished\n";
  const r = parseReviewsCsv(csv, { skipUnpublished: true });
  assert.equal(r.rows.length, 1);
  assert.equal(r.hiddenInSource, 1);
  assert.ok(detectFormat(["product_handle", "rating", "body"]));
});

test("detectSource and AliExpress id", () => {
  assert.equal(detectSource("https://www.aliexpress.com/item/1005006123456789.html"), "aliexpress");
  assert.equal(detectSource("https://de.aliexpress.us/item/1005006123456789.html"), "aliexpress");
  assert.equal(detectSource("https://www.amazon.co.uk/dp/B0ABCDEF12"), "amazon");
  assert.equal(detectSource("https://www.temu.com/goods.html?goods_id=1"), "temu");
  assert.equal(detectSource("https://other.store/products/x"), "other");
  assert.equal(detectSource("not a url"), null);
  assert.equal(aliexpressProductId("https://www.aliexpress.com/item/1005006123456789.html?spm=a"), "1005006123456789");
});

test("applyFilters", () => {
  const list = [
    { rating: 5, body: "a", authorName: "x", authorCountry: "US", media: [{ url: "https://i", type: "image" as const }] },
    { rating: 3, body: "b", authorName: "y", authorCountry: "FR" },
    { rating: 4, body: "", authorName: "z", authorCountry: "US" },
    { rating: 0, body: "bad", authorName: "q" },
  ];
  assert.equal(applyFilters(list, {}).length, 3);
  assert.equal(applyFilters(list, { minRating: 4 }).length, 2);
  assert.equal(applyFilters(list, { mediaOnly: true }).length, 1);
  assert.equal(applyFilters(list, { withTextOnly: true }).length, 2);
  assert.equal(applyFilters(list, { countries: ["us"] }).length, 2);
  assert.equal(applyFilters(list, { maxReviews: 1 }).length, 1);
});

test("parseDate accepts common formats", () => {
  assert.equal(parseDate("2025-03-01")?.getUTCFullYear(), 2025);
  assert.ok(parseDate("Reviewed in the United States on March 3, 2024"));
  assert.equal(parseDate("nonsense"), null);
  assert.equal(parseDate(""), null);
});

test("moderation helpers", () => {
  assert.ok(looksLikeSpam("visit http://a.com and http://b.com"));
  assert.ok(looksLikeSpam("wow!!!!!!!!!!!!!!!!!!!!"));
  assert.ok(!looksLikeSpam("Really nice shirt, see www.brand.com"));
  assert.ok(!containsProfanity("This is a lovely product"));
  assert.equal(clean("  a\u0000b  ", 10), "ab");
  assert.equal(clean("abcdef", 3), "abc");
  assert.ok(isEmail("a@b.co"));
  assert.ok(!isEmail("a@b"));
});

test("email tokens are signed and tamper-proof", async () => {
  const { signToken, verifyToken } = await import("../app/lib/token.server");
  const t = signToken({ r: "req1", p: "123" });
  assert.deepEqual(verifyToken(t), { r: "req1", p: "123" });
  const [body, sig] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ r: "req2", p: "123" })).toString("base64url");
  assert.equal(verifyToken(`${forged}.${sig}`), null);
  assert.equal(verifyToken(`${body}.x${sig.slice(1)}`), null);
  assert.equal(verifyToken("garbage"), null);
});

test("Amazon and JSON-LD page parsers", () => {
  const amazon = `<div data-hook="review" id="R1"><span data-hook="review-star-rating"><span class="a-icon-alt">4.0 out of 5 stars</span></span>
    <a data-hook="review-title"><span>4.0 out of 5 stars</span><span>Solid</span></a>
    <span data-hook="review-date">Reviewed in the United States on March 3, 2024</span>
    <span class="a-profile-name">Kim</span><span data-hook="review-body"><span>Works great.</span></span>
    <img class="review-image-tile" src="https://m.media-amazon.com/images/I/abc._SY88.jpg"></div>`;
  const [a] = parseAmazonReviews(amazon);
  assert.equal(a.rating, 4);
  assert.equal(a.title, "Solid");
  assert.equal(a.authorCountry, "US");
  assert.equal(a.media?.[0].url, "https://m.media-amazon.com/images/I/abc.jpg");
  const ld = `<script type="application/ld+json">{"@type":"Product","review":[{"@type":"Review","reviewRating":{"ratingValue":8,"bestRating":10},"author":{"name":"Lee"},"reviewBody":"Good","datePublished":"2024-01-02"}]}</script>`;
  const [j] = parseJsonLdReviews(ld);
  assert.equal(j.rating, 4);
  assert.equal(j.authorName, "Lee");
});

function signedWebhook(body: string, headers: Record<string, string> = {}) {
  return new Request("https://app.example.com/webhooks/shop/redact", {
    method: "POST",
    body,
    headers: {
      "X-Shopify-Topic": "shop/redact",
      "X-Shopify-Shop-Domain": "demo.myshopify.com",
      "X-Shopify-Webhook-Id": "w1",
      "X-Shopify-Hmac-Sha256": createHmac("sha256", process.env.SHOPIFY_API_SECRET!).update(body).digest("base64"),
      ...headers,
    },
  });
}
const rejectsWith = (status: number) => (error: unknown) => error instanceof Response && error.status === status;

test("verifyWebhook accepts a genuine webhook without needing a session", async () => {
  const hook = await verifyWebhook(signedWebhook('{"shop_domain":"demo.myshopify.com","name":"Zoë"}'));
  assert.equal(hook.shop, "demo.myshopify.com");
  assert.equal(hook.topic, "shop/redact");
  assert.deepEqual(hook.payload, { shop_domain: "demo.myshopify.com", name: "Zoë" });
});

test("verifyWebhook rejects forged, incomplete and malformed webhooks", async () => {
  const forged = createHmac("sha256", "wrong-secret").update("{}").digest("base64");
  await assert.rejects(verifyWebhook(signedWebhook("{}", { "X-Shopify-Hmac-Sha256": forged })), rejectsWith(401));
  await assert.rejects(verifyWebhook(signedWebhook("{}", { "X-Shopify-Hmac-Sha256": "AAAA" })), rejectsWith(401));
  await assert.rejects(verifyWebhook(signedWebhook("{}", { "X-Shopify-Hmac-Sha256": "" })), rejectsWith(400));
  await assert.rejects(verifyWebhook(signedWebhook("{}", { "X-Shopify-Shop-Domain": "evil.example.com" })), rejectsWith(400));
  await assert.rejects(verifyWebhook(signedWebhook("not json")), rejectsWith(400));
  await assert.rejects(verifyWebhook(new Request("https://app.example.com/webhooks/shop/redact")), rejectsWith(405));
});

test("handleWebhook answers 200, or 500 when the handler fails so Shopify retries", async () => {
  assert.equal((await handleWebhook(signedWebhook("{}"), async () => {})).status, 200);
  const failed = await handleWebhook(signedWebhook("{}"), async () => {
    throw new Error("expected in this test");
  });
  assert.equal(failed.status, 500);
});
