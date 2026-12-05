import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { toCsv } from "../lib/csv";
import { buildSampleCsv } from "../lib/importers/csv-sample";
import { recentProductHandles } from "../lib/products.server";

// GET /app/export?type=reviews|questions|sample  -> CSV download (fetched by the admin page).
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const type = new URL(request.url).searchParams.get("type");

  if (type === "sample") {
    const handles = await recentProductHandles(admin, 3);
    return new Response(buildSampleCsv(handles), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="brainbox-reviews-sample.csv"',
      },
    });
  }
  const headers = {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="brainbox-${type === "questions" ? "questions" : "reviews"}.csv"`,
  };

  if (type === "questions") {
    const rows = await db.question.findMany({ where: { shop: session.shop }, orderBy: { createdAt: "desc" } });
    const csv = toCsv([
      ["product_id", "product_handle", "product_title", "question", "asker_name", "asker_email", "answer", "status", "date"],
      ...rows.map((q) => [
        q.productId,
        q.productHandle,
        q.productTitle,
        q.body,
        q.askerName,
        q.askerEmail,
        q.answer,
        q.status,
        q.createdAt.toISOString(),
      ]),
    ]);
    return new Response(`\uFEFF${csv}`, { headers });
  }

  const rows = await db.review.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
    include: { media: { orderBy: { position: "asc" } } },
  });
  // Same column names our importer reads, so exports can be re-imported.
  const csv = toCsv([
    [
      "id",
      "product_id",
      "product_handle",
      "product_title",
      "rating",
      "title",
      "body",
      "reviewer_name",
      "reviewer_email",
      "country",
      "review_date",
      "status",
      "verified",
      "source",
      "picture_urls",
      "reply",
      "helpful_votes",
    ],
    ...rows.map((r) => [
      r.id,
      r.productId,
      r.productHandle,
      r.productTitle,
      r.rating,
      r.title,
      r.body,
      r.authorName,
      r.authorEmail,
      r.authorCountry,
      r.createdAt.toISOString(),
      r.status,
      r.verified,
      r.source,
      r.media.map((m) => m.url || m.sourceUrl).filter(Boolean).join(","),
      r.reply,
      r.helpfulCount,
    ]),
  ]);
  return new Response(`\uFEFF${csv}`, { headers });
};
