// Pure-logic tests. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleWebhook, verifyWebhook } from "../app/lib/webhook.server";
import { parseCsv, toCsv } from "../app/lib/csv";
import { parseReviewsCsv, detectFormat } from "../app/lib/importers/csv-formats";
import { applyFilters, detectSource, parseDate } from "../app/lib/importers/types";
import { clean, containsProfanity, isEmail, looksLikeSpam } from "../app/lib/moderation";
import { entryAt, packHistory } from "../app/lib/history";
import { parseAmazonReviews, parseJsonLdReviews, aliexpressProductId } from "../app/lib/importers/marketplaces.server";
import { readFileSync } from "node:fs";
import { croppedImage, requestEmail, type RequestEmailInput } from "../app/lib/email-html";
import { writeNotice, writePage, type WritePageInput } from "../app/lib/write-page";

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

// ------------------------------------------------------------ emails and the review page
const NASTY = `<script>alert("x")</script>'{{ shop.email }}{% layout none %}`;
const mail = (over: Partial<RequestEmailInput> = {}) =>
  requestEmail({
    shopName: "Tea & Co", orderName: "#1001", heading: "We'd love your feedback", body: "Hi there", star: "#FFB400",
    products: [{ title: "Mug", image: "https://cdn.shopify.com/s/files/1/mug.jpg?v=12&width=240", url: "https://x.myshopify.com/apps/brainbox/write?token=abc.def" }],
    unsubscribe: "https://app.example/unsubscribe?token=u", isReminder: false, watermark: true,
    brand: { url: "https://reviews.example", mark: "https://app.example/email-mark.png" },
    ...over,
  });

test("review request email: five equal star links carry the token and rating", () => {
  const html = mail();
  for (const n of [1, 2, 3, 4, 5]) assert.ok(html.includes(`href="https://x.myshopify.com/apps/brainbox/write?token=abc.def&amp;rating=${n}"`), `star ${n}`);
  const tiles = [...html.matchAll(/<td width="20%"[\s\S]*?<\/td>/g)].map((m) => m[0].replace(/rating=\d|aria-label="[^"]*"|>\d</g, ""));
  assert.equal(tiles.length, 5);
  assert.equal(new Set(tiles).size, 1, "every rating looks the same");
  assert.ok(html.includes('href="https://app.example/unsubscribe?token=u"'));
  assert.ok(html.includes("Tea &amp; Co"));
  assert.match(html, /mug\.jpg\?v=12&amp;width=1120&amp;height=680&amp;crop=center/);
});

test("review request email: shopper and merchant text is escaped", () => {
  const html = mail({ shopName: NASTY, orderName: NASTY, heading: NASTY, body: `${NASTY}\nsecond line`, products: [{ title: NASTY, image: `https://cdn.shopify.com/"><script>`, url: "https://x/write?token=t" }], star: `red" onclick="x` });
  assert.ok(!/<script/i.test(html));
  assert.ok(!html.includes('onclick="x'));
  assert.ok(html.includes("<br>second line"));
  assert.ok(html.includes("#FFB400"), "an unusable star colour falls back to gold");
});

test("email signature: Free plan only, and readable with images blocked", () => {
  const free = mail();
  assert.match(free, /Powered by<br><strong[^>]*>BrainBox Reviews<\/strong>/);
  assert.match(free, /bgcolor="#4634B8"[\s\S]*?alt="&#9733;"/);
  assert.ok(free.indexOf("Powered by") > free.indexOf("Unsubscribe"), "after everything of the merchant's");
  assert.ok(!mail({ watermark: false }).includes("BrainBox"));
  assert.ok(mail({ isReminder: true }).includes("Reminder, order #1001"));
});

test("emails only crop images on Shopify's own CDN", () => {
  assert.equal(croppedImage("https://example.com/a.jpg", 10, 10), "https://example.com/a.jpg");
  assert.equal(croppedImage("not a url", 10, 10), "not a url");
});

const ASSETS = "extensions/brainbox-reviews/assets/bb-write";
const pageAssets = { css: readFileSync(`${ASSETS}.css`, "utf8"), js: readFileSync(`${ASSETS}.js`, "utf8"), strings: { en: { w_order: "Order [order]." }, de: { w_order: "Bestellung [order]." } } };
const input: WritePageInput = { token: "abc.def", productTitle: "Mug", orderName: "#1001", customerName: "Ada", customerEmail: "ada@example.com", preset: 4, star: "#FFB400", accent: "#111111", watermark: true };

test("review page: user text can't become HTML or Liquid", () => {
  const html = writePage({ ...input, token: NASTY, productTitle: NASTY, orderName: NASTY, customerName: NASTY, customerEmail: NASTY, productImage: NASTY, more: [{ title: NASTY, url: NASTY }], questions: [{ id: "q", label: NASTY, type: "choice", options: [NASTY, "b"] }], star: NASTY, accent: NASTY }, pageAssets)
    + writeNotice({ kind: "already", productTitle: NASTY, more: [{ title: NASTY, url: NASTY }] }, pageAssets.strings);
  assert.ok(!html.includes('alert("x")'));
  assert.ok(!html.includes("shop.email }}") && !html.includes("{% layout"));
  // Liquid left in the page is only our own: raw blocks and the choice of language.
  const liquid = html.replace(/\{% raw %\}[\s\S]*?\{% endraw %\}/g, "");
  const tags = new Set([...liquid.matchAll(/\{[{%][^}]*[}%]\}/g)].map((m) => m[0].replace(/'[^']*'/, "''")));
  assert.deepEqual([...tags].sort(), ["{% case request.locale.iso_code %}", "{% else %}", "{% endcase %}", "{% when '' %}", "{{ request.locale.iso_code }}"].sort());
});

test("review page: keeps the emailed rating and token, and our mark only on the Free plan", () => {
  const html = writePage(input, pageAssets);
  assert.ok(html.includes('data-preset="4"') && html.includes('data-token="abc.def"'));
  assert.ok(html.includes("{% when 'de' %}Bestellung #1001.{% else %}Order #1001.{% endcase %}"));
  assert.match(html, /class="bb-seal"[\s\S]*width="24" height="24"/);
  assert.ok(!writePage({ ...input, watermark: false }, pageAssets).includes('class="bb-seal"'));
  assert.ok(!/<\/script|<\/style|\{%/i.test(pageAssets.js + pageAssets.css), "the inlined files can't close their own tag or Liquid block");
});

test("packHistory lines reviews up from oldest to newest", () => {
  const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n, 12));
  const rows = [5, 3, 4].map((rating, i) => ({ id: `r${i}`, rating, createdAt: day(i) })).reverse();
  const h = packHistory(rows, 3, [{ id: "r1", url: "a.jpg" }, { id: "gone", url: "b.jpg" }]);
  assert.equal(h.ratings, "534");
  assert.equal(h.goal, 5);
  assert.deepEqual(h.photos, [{ rank: 1, url: "a.jpg" }]);
  assert.equal(entryAt(h, 1).rating, 3);
  assert.equal(entryAt(h, 1).date.toISOString().slice(0, 10), "2026-01-02");
  assert.deepEqual(packHistory([], 0), { count: 0, goal: 5, ratings: "", days: [], photos: [] });
});

test("packHistory groups neighbours in big stores and copes with rows it was not given", () => {
  const rows = Array.from({ length: 1000 }, (_, i) => ({ id: `r${i}`, rating: i < 500 ? 5 : 2, createdAt: new Date(Date.UTC(2026, 0, 1) - i * 86_400_000) }));
  const h = packHistory(rows, 1200);
  assert.equal(h.count, 1200);
  assert.equal(h.ratings.length, 600);
  assert.equal(h.ratings[0], "2");
  assert.equal(h.ratings[599], "5");
  assert.equal(entryAt(h, 1199).rating, 5);
  assert.equal(entryAt(h, 0).several, true);
});

test("storefront requests: only Shopify's own signature is accepted", async () => {
  const { proxySignatureValid, verifyProxy } = await import("../app/lib/proxy.server");
  const { createHmac } = await import("node:crypto");
  const secret = "hush";
  const signed = (query: string) => {
    const params = new URLSearchParams(query);
    const text = [...new Set(params.keys())].sort().map((k) => `${k}=${params.getAll(k).join(",")}`).join("");
    params.set("signature", createHmac("sha256", secret).update(text).digest("hex"));
    return params;
  };
  const now = Math.floor(Date.now() / 1000);
  const query = `shop=a.myshopify.com&logged_in_customer_id=&path_prefix=%2Fapps%2Fbrainbox&timestamp=${now}&extra=1&extra=2`;
  assert.ok(proxySignatureValid(signed(query), secret));
  assert.ok(!proxySignatureValid(signed(query), "other"));
  assert.ok(!proxySignatureValid(signed(query), ""));
  const changed = signed(query);
  changed.set("logged_in_customer_id", "5");
  assert.ok(!proxySignatureValid(changed, secret));
  const twice = signed(query);
  twice.append("shop", "b.myshopify.com");
  assert.ok(!proxySignatureValid(twice, secret));
  const get = (params: URLSearchParams) => verifyProxy(new Request(`https://app.example/proxy/reviews?${params}`), secret);
  assert.equal(get(signed(query)).shop, "a.myshopify.com");
  assert.throws(() => get(signed(query.replace(String(now), String(now - 600)))), "an old request can't be replayed");
  assert.throws(() => get(new URLSearchParams("shop=a.myshopify.com")));
});

test("text cut in the middle of an emoji can still be stored", async () => {
  const { clean } = await import("../app/lib/moderation");
  assert.equal(clean("abc😀", 4), "abc");
  assert.equal(clean("abc😀", 5), "abc😀");
  assert.ok((clean("\ude00 ok 👍🏽", 50) as string & { isWellFormed(): boolean }).isWellFormed());
});

test("the website's demo runs exactly what stores get", async () => {
  const fs = await import("node:fs");
  const { FILES, texts } = (await import("../scripts/site-widget.mjs" as string)) as { FILES: string[]; texts: () => string };
  const read = (f: string) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  for (const f of FILES) assert.ok(read(`landing/widget/${f}`) === read(`extensions/brainbox-reviews/assets/${f}`), `${f} is out of date: run node scripts/site-widget.mjs`);
  assert.ok(read("landing/widget/i18n.json") === texts(), "texts are out of date: run node scripts/site-widget.mjs");
});

test("a request we refuse early doesn't take the next visitor's request down with it", async () => {
  await import("../app/lib/connections.server");
  const http = await import("node:http");
  const server = http.createServer((req, res) => {
    if (Number(req.headers["content-length"]) > 1000) return void res.writeHead(413).end(); // answers without reading
    req.resume().on("end", () => res.end("ok"));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  assert.ok(server.keepAliveTimeout > 120_000 && server.headersTimeout > server.keepAliveTimeout, "we don't hang up before the proxy does");
  const { port } = server.address() as { port: number };
  // Like the proxy: one connection for everybody.
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
  const post = (size: number) =>
    new Promise<{ status?: number; connection?: string }>((ok, no) => {
      const req = http.request({ port, host: "127.0.0.1", agent, method: "POST", headers: { "content-length": size } }, (res) => {
        res.resume().on("end", () => ok({ status: res.statusCode, connection: res.headers.connection }));
      });
      req.on("error", no);
      req.end(Buffer.alloc(size));
    });
  for (let i = 0; i < 5; i++) {
    assert.deepEqual(await post(300_000), { status: 413, connection: "close" });
    assert.deepEqual(await post(10), { status: 200, connection: "keep-alive" });
  }
  agent.destroy();
  server.close();
});
