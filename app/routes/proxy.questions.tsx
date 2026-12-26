import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { verifyProxy } from "../lib/proxy.server";
import { askQuestion, listPublicQuestions } from "../models/questions.server";
import { getSettings } from "../models/shop.server";
import { clean, isEmail } from "../lib/moderation";
import { showWatermark } from "../lib/plans";
import { clientIp, rateLimited } from "../lib/rate-limit.server";

// GET  /apps/brainbox/questions?product_id=123&page=1
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop, url } = verifyProxy(request);
  const productId = url.searchParams.get("product_id")?.replace(/\D/g, "");
  if (!productId) return Response.json({ error: "Missing parameters" }, { status: 400 });
  const settings = await getSettings(shop);
  if (!settings.qaEnabled) return Response.json({ enabled: false, questions: [], total: 0 });
  const list = await listPublicQuestions({
    shop,
    productId,
    page: Math.max(1, Math.floor(Number(url.searchParams.get("page")) || 1)),
  });
  return Response.json(
    { enabled: true, config: { watermark: showWatermark(settings.plan) }, ...list },
    { headers: { "Cache-Control": "public, max-age=30" } },
  );
};

// POST /apps/brainbox/questions  (form: product_id, product_title, product_handle, body, name, email)
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = verifyProxy(request);
  const settings = await getSettings(shop);
  if (!settings.qaEnabled) return Response.json({ ok: false, error: "Questions are turned off" }, { status: 403 });

  const ip = clientIp(request);
  if (rateLimited(`question:${shop}:${ip}`, 5, 10 * 60 * 1000)) {
    return Response.json({ ok: false, error: "Too many questions. Please try again later." }, { status: 429 });
  }
  const form = await request.formData().catch(() => null);
  if (!form) return Response.json({ ok: false, error: "Invalid form data" }, { status: 400 });
  if (clean(form.get("website"), 200)) return Response.json({ ok: true });

  const productId = clean(form.get("product_id"), 40).replace(/\D/g, "");
  const body = clean(form.get("body"), 1000);
  const name = clean(form.get("name"), 80);
  const email = clean(form.get("email"), 200).toLowerCase();
  if (!productId) return Response.json({ ok: false, error: "Missing product" }, { status: 400 });
  if (body.length < 5) return Response.json({ ok: false, error: "Please write your question" }, { status: 400 });
  if (!name) return Response.json({ ok: false, error: "Please enter your name" }, { status: 400 });
  if (email && !isEmail(email)) return Response.json({ ok: false, error: "Please enter a valid email" }, { status: 400 });

  await askQuestion({
    shop,
    productId,
    productTitle: clean(form.get("product_title"), 255),
    productHandle: clean(form.get("product_handle"), 255),
    body,
    askerName: name,
    askerEmail: email || null,
    ip,
  });
  return Response.json({ ok: true });
};
