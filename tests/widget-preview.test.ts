import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isLook } from "../app/lib/looks";
import { renderBlock } from "../app/lib/theme-liquid";
import { answer, emptyFeed, exampleFeed, previewPage, type PreviewFeed, type ThemeFiles } from "../app/lib/widget-preview";

const ext = path.resolve(import.meta.dirname, "../extensions/brainbox-reviews");
const read = (dir: string) => Object.fromEntries(fs.readdirSync(path.join(ext, dir)).map((f) => [f.replace(".liquid", ""), fs.readFileSync(path.join(ext, dir, f), "utf8")]));
const strings = JSON.parse(fs.readFileSync(path.join(ext, "locales/en.default.json"), "utf8")).brainbox as Record<string, string>;
const files: ThemeFiles = { css: "", blocks: read("blocks"), snippets: read("snippets"), asset: (name) => `/assets/${name}` };

const feed: PreviewFeed = {
  example: false,
  shopName: "A & B",
  product: { id: "7", title: `<img src=x onerror=alert(1)> "Mug"`, handle: "mug", image: null, price: "$5.00" },
  config: { qaEnabled: true, watermark: true },
  own: {
    summary: { count: 2, average: 4.5, distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 } },
    reviews: [5, 4].map((rating, i) => ({ id: `r${i}`, rating, title: "T", body: "B", author: "A", country: null, verified: true, featured: false, reply: null, helpful: i, answers: {}, productTitle: "Mug", productHandle: "mug", createdAt: "2026-01-01T00:00:00Z", media: [] })),
  },
  store: { summary: { count: 2, average: 4.5, distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 } }, best: [] },
  questions: [],
};

test("every theme block renders in the admin preview, with the chosen look", () => {
  const product = { id: 7, title: "Mug", handle: "mug", metafields: { reviews: { rating: { value: { rating: "4.5" } }, rating_count: { value: 2 } } } };
  const globals = { product, routes: { root_url: "/" }, request: { locale: { iso_code: "en" }, page_type: "index" } };
  for (const [name, source] of Object.entries(files.blocks)) {
    const html = renderBlock(source, { look: "paper", floating_tab: true }, globals, { ...files, strings });
    assert.match(html, /data-look="paper"/, name);
    assert.doesNotMatch(html, /\{%|\{\{|%\}|\}\}|undefined|NaN/, name);
  }
});

test("the preview renders each page and escapes store text", () => {
  for (const scene of ["product", "home", "sample"] as const) {
    const html = previewPage({ scene, look: "poster", tone: "dark", feed, strings }, files);
    assert.match(html, /data-bb-widget="/);
    assert.match(html, /data-look="poster"/);
    assert.match(html, /--bb-accent: #ffffff/);
    assert.doesNotMatch(html, /<img src=x/);
    assert.doesNotMatch(html, /<script src=/);
  }
});

test("the preview answers like the storefront and never accepts a review", () => {
  const list = answer(feed, "/apps/brainbox/reviews?product_id=7&rating=4&per_page=6") as { reviews: unknown[]; total: number };
  assert.equal(list.total, 1);
  assert.equal((answer(feed, "/apps/brainbox/submit", "POST") as { ok: boolean }).ok, false);
});

test("a store without reviews gets shapes marked as an example, or its real empty state", () => {
  const example = exampleFeed(emptyFeed(feed));
  assert.ok(example.example && example.own.reviews.every((r) => r.author === "Example" && /^[━ ]+$/.test(r.body)));
  assert.equal(emptyFeed(feed).own.reviews.length, 0);
});

test("only the four looks are accepted", () => {
  for (const look of ["glass", "paper", "poster", "clean"]) assert.ok(isLook(look));
  for (const other of ["app", "", null, "Glass", "constructor"]) assert.ok(!isLook(other));
});
