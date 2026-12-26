import type { ActionFunctionArgs } from "react-router";
import { verifyProxy } from "../lib/proxy.server";
import db from "../db.server";
import { clean } from "../lib/moderation";
import { clientIp, rateLimited } from "../lib/rate-limit.server";

// POST /apps/brainbox/helpful  body: review_id=... or question_id=...
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = verifyProxy(request);
  const form = await request.formData().catch(() => null);
  const reviewId = clean(form?.get("review_id"), 40);
  const questionId = clean(form?.get("question_id"), 40);
  const id = reviewId || questionId;
  if (!id) return Response.json({ ok: false }, { status: 400 });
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
