import type { ActionFunctionArgs } from "react-router";
import { verifyProxy } from "../lib/proxy.server";
import db from "../db.server";
import { createReview, MAX_MEDIA, mediaKind, uploadMedia } from "../models/reviews.server";
import { completeRequest, type RequestProduct } from "../models/requests.server";
import { afterReviewSubmitted } from "../models/notifications.server";
import { clean, isEmail } from "../lib/moderation";
import { verifyToken } from "../lib/token.server";
import { clientIp, rateLimited } from "../lib/rate-limit.server";
import { getSettings } from "../models/shop.server";
import { withTimeout } from "../lib/timeout";
import { isPro, REWARDS_ENABLED } from "../lib/plans";
import { parseQuestions, readAnswers } from "../lib/review-questions";

const MAX_REQUEST_BYTES = 120 * 1024 * 1024;
/**
 * Uploads are held in memory while they are passed on to Shopify. Big ones share a budget, one per
 * visitor at a time, and an upload that stalls gives its place back.
 */
const BIG_BYTES = 15 * 1024 * 1024;
const BIG_BUDGET = 300 * 1024 * 1024;
const RECEIVE_MS = 3 * 60_000;
const bigUploads = new Map<string, number>();
/** Reviews being saved right now, so a double tap on Submit can't save the same one twice. */
const saving = new Set<string>();

const fail = (error: string, status = 400) => Response.json({ ok: false, error }, { status });

// POST /apps/brainbox/submit (multipart/form-data)
export const action = async ({ request }: ActionFunctionArgs) => {
  const size = Number(request.headers.get("content-length")) || 0;
  const big = size > BIG_BYTES && size <= MAX_REQUEST_BYTES;
  const visitor = clientIp(request);
  if (big) {
    const used = [...bigUploads.values()].reduce((sum, n) => sum + n, 0);
    if (bigUploads.has(visitor) || used + size > BIG_BUDGET) {
      return fail("Another upload is still running. Please try again in a minute.", 503);
    }
    bigUploads.set(visitor, size);
  }
  const mine: string[] = [];
  try {
    return await submit(request, (key) => {
      if (saving.has(key)) return false;
      saving.add(key);
      mine.push(key);
      return true;
    });
  } finally {
    if (big) bigUploads.delete(visitor);
    for (const key of mine) saving.delete(key);
  }
};

async function submit(request: Request, claim: (key: string) => boolean) {
  const { shop, url } = verifyProxy(request);
  const loggedInCustomerId = url.searchParams.get("logged_in_customer_id") || null;

  const ip = clientIp(request);
  if (rateLimited(`review:${shop}:${ip}`, 6, 10 * 60 * 1000)) {
    return fail("Too many reviews submitted. Please try again later.", 429);
  }

  // Up to MAX_MEDIA files plus text; refuse obviously oversized bodies before
  // buffering them in memory.
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) {
    return fail("Your photos or videos are too large. Please send smaller files.", 413);
  }

  let form: FormData;
  try {
    form = await withTimeout(request.formData(), RECEIVE_MS, "upload");
  } catch {
    return fail("Invalid form data");
  }

  // Honeypot: real visitors never fill this hidden field.
  if (clean(form.get("website"), 200)) return Response.json({ ok: true, status: "pending" });

  const rating = Number(form.get("rating"));
  const body = clean(form.get("body"), 5000);
  const title = clean(form.get("title"), 150);
  const authorName = clean(form.get("name"), 80);
  let authorEmail = clean(form.get("email"), 200).toLowerCase();
  const locale = clean(form.get("locale"), 10) || null;
  let productId = clean(form.get("product_id"), 40).replace(/\D/g, "");
  let productTitle = clean(form.get("product_title"), 255);
  let productHandle = clean(form.get("product_handle"), 255);

  // Verified buyer: the review came from a signed review-request email link.
  let verified = false;
  let orderId: string | null = null;
  let requestId: string | null = null;
  const token = verifyToken<{ r: string; p: string }>(clean(form.get("token"), 2000));
  if (token) {
    const req = await db.reviewRequest.findFirst({ where: { id: token.r, shop } });
    const items = req ? (JSON.parse(req.productIds) as RequestProduct[]) : [];
    const item = items.find((p) => p.id === token.p);
    if (req && item) {
      // One verified review per product per order: the emailed link must not be
      // reusable to post many "Verified buyer" reviews.
      if (!claim(`order:${shop}:${req.orderId}:${item.id}`)) return fail("Your review is already being saved. Thank you!", 409);
      const already = await db.review.findFirst({
        where: { shop, orderId: req.orderId, productId: item.id },
        select: { id: true },
      });
      if (already) return fail("You have already reviewed this product. Thank you!", 409);
      verified = true;
      // The verified review belongs to the order's buyer (also keeps GDPR
      // redaction by email working), whatever the form says.
      authorEmail = req.customerEmail;
      orderId = req.orderId;
      requestId = req.id;
      productId = item.id;
      productTitle ||= item.title;
      productHandle ||= item.handle ?? "";
    }
  }

  if (!productId) return fail("Missing product");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Please choose a star rating");
  if (body.length < 2) return fail("Please write a few words about the product");
  if (!authorName) return fail("Please enter your name");
  if (authorEmail && !isEmail(authorEmail)) return fail("Please enter a valid email");

  if (authorEmail) {
    if (!claim(`email:${shop}:${productId}:${authorEmail}`)) return fail("Your review is already being saved. Thank you!", 409);
    const duplicate = await db.review.findFirst({
      where: { shop, productId, authorEmail },
      select: { id: true },
    });
    if (duplicate) return fail("You have already reviewed this product. Thank you!", 409);
  }

  // Without an email address, the same name and text from the same place is a second tap on Submit.
  if (!authorEmail) {
    if (!claim(`text:${shop}:${productId}:${ip}:${authorName}:${body}`)) return fail("Your review is already being saved. Thank you!", 409);
    const again = await db.review.findFirst({
      where: { shop, productId, ip, authorName, body, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } },
      select: { id: true },
    });
    if (again) return fail("You have already reviewed this product. Thank you!", 409);
  }

  // Custom review questions are a Pro feature; answers to unknown questions are dropped.
  const settings = await getSettings(shop);
  const attributes = isPro(settings.plan)
    ? readAnswers(parseQuestions(settings.formQuestions), (n) => form.get(n))
    : null;

  const files = form
    .getAll("media")
    .concat(form.getAll("photos"))
    .filter((f): f is File => typeof f === "object" && f !== null && "size" in f && f.size > 0)
    .slice(0, MAX_MEDIA);

  const review = await createReview({
    shop,
    productId,
    productTitle,
    productHandle,
    rating,
    title,
    body,
    authorName,
    authorEmail: authorEmail || null,
    customerId: loggedInCustomerId,
    orderId,
    verified,
    source: verified ? "email" : "web",
    ip,
    locale,
    attributes,
  });

  let rejectedFiles = 0;
  let position = 0;
  for (const file of files) {
    const kind = mediaKind(file);
    if (!kind) {
      rejectedFiles++;
      continue;
    }
    try {
      const fileId = await uploadMedia(shop, file, kind);
      await db.reviewMedia.create({
        data: { reviewId: review.id, fileId, type: kind, position: position++ },
      });
    } catch (error) {
      rejectedFiles++;
      console.error(`[submit] media upload failed for ${shop}`, error);
    }
  }

  if (requestId) {
    // Complete the request once every product in it has been reviewed.
    const req = await db.reviewRequest.findUnique({ where: { id: requestId } });
    if (req) {
      const ids = (JSON.parse(req.productIds) as RequestProduct[]).map((p) => p.id);
      const done = await db.review.count({
        where: { shop, orderId: req.orderId, productId: { in: ids } },
      });
      if (done >= ids.length) await completeRequest(requestId);
    }
  }

  // The review is saved. Alerts and integrations talk to other services, which can be slow, so the
  // shopper only waits for them when there may be a reward code to show.
  const after = afterReviewSubmitted(review.id).catch((error) => {
    console.error(`[submit] follow-up failed for ${review.id}`, error);
    return { reward: null };
  });
  const { reward } = REWARDS_ENABLED ? await after : { reward: null };
  return Response.json({ ok: true, status: review.status, reward, rejectedFiles });
}

export const loader = () => new Response("Method Not Allowed", { status: 405 });
