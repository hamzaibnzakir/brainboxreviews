import { toCsv } from "../csv";
import { CSV_TEMPLATE_HEADERS } from "./csv-formats";

/** One line per column, shown on the import page next to the sample download. */
export const CSV_COLUMN_GUIDE: Array<{ column: string; required: string; example: string; notes: string }> = [
  { column: "product_handle", required: "Yes*", example: "linen-overshirt", notes: "End of the product URL: yourstore.com/products/linen-overshirt" },
  { column: "product_id", required: "Yes*", example: "8123456789012", notes: "Use instead of the handle if you prefer. *One of the two is needed" },
  { column: "rating", required: "Yes", example: "5", notes: "Whole number from 1 to 5" },
  { column: "title", required: "No", example: "Great fit", notes: "Short headline" },
  { column: "body", required: "Yes", example: "Soft fabric and fast delivery.", notes: "The review text. Use quotes if it contains commas" },
  { column: "reviewer_name", required: "No", example: "Jane S.", notes: "Shown on the review. Defaults to Anonymous" },
  { column: "reviewer_email", required: "No", example: "jane@example.com", notes: "Never shown to shoppers" },
  { column: "review_date", required: "No", example: "2026-01-15", notes: "YYYY-MM-DD. Defaults to the import date" },
  { column: "country", required: "No", example: "US", notes: "Two-letter country code" },
  { column: "picture_urls", required: "No", example: "https://site.com/a.jpg|https://site.com/b.jpg", notes: "Public image or video links. Separate several with |" },
  { column: "reply", required: "No", example: "Thanks Jane!", notes: "Your public reply" },
];

const EXAMPLES = [
  {
    rating: 5,
    title: "Exactly as described",
    body: "Great quality and it arrived two days early. I would order again.",
    name: "Jane S.",
    email: "jane@example.com",
    date: "2026-01-15",
    country: "US",
    photos: "",
    reply: "Thank you Jane, happy you like it!",
  },
  {
    rating: 4,
    title: "Good value",
    body: "Fits well. Shipping took a week, but the quality is worth it.",
    name: "Marco R.",
    email: "",
    date: "2026-02-03",
    country: "IT",
    photos: "",
    reply: "",
  },
  {
    rating: 5,
    title: "",
    body: "Second time buying, still perfect.",
    name: "Aisha K.",
    email: "",
    date: "2026-02-20",
    country: "GB",
    photos: "",
    reply: "",
  },
];

/** A ready-to-fill CSV. Uses the store's own product handles when we have them. */
export function buildSampleCsv(handles: string[] = []) {
  const pick = (i: number) => handles.length ? handles[i % handles.length] : "your-product-handle";
  const rows = EXAMPLES.map((e, i) => [
    pick(i),
    "",
    e.rating,
    e.title,
    e.body,
    e.name,
    e.email,
    e.date,
    e.country,
    e.photos,
    e.reply,
  ]);
  // BOM so Excel opens accented names correctly.
  return "﻿" + toCsv([CSV_TEMPLATE_HEADERS, ...rows]) + "\r\n";
}
