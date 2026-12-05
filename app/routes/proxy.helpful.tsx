import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { clientIp, rateLimited } from "../lib/rate-limit.server";

// POST /apps/brainbox/helpful  body: review_id=... or question_id=...
export const action = async ({ request }: ActionFunctionArgs) => {
  await authenticate.public.appProxy(request);
  const shop = new URL(request.url).searchParams.get("shop");
  const form = await request.formData();
  const reviewId = String(form.get("review_id") ?? "");
  const questionId = String(form.get("question_id") ?? "");
  const id = reviewId || questionId;
  if (!shop || !id) return Response.json({ ok: false }, { status: 400 });
  if (rateLimited(`helpful:${clientIp(request)}:${id}`, 1, 24 * 60 * 60 * 1000)) {
    return Response.json({ ok: true });
  }
  const where = { id, shop, status: "published" };
  const data = { helpfulCount: { increment: 1 } };
  if (reviewId) await db.review.updateMany({ where, data });
  else await db.question.updateMany({ where, data });
  return Response.json({ ok: true });
};

export const loader = () => new Response("Method Not Allowed", { status: 405 });
