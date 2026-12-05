import type { ReviewRequest, ShopSettings } from "@prisma/client";
import db from "../db.server";
import { isOptedOut, unsubscribeUrl } from "../lib/unsubscribe.server";
import { unauthenticated } from "../shopify.server";
import { FREE_DAILY_EMAILS, isPro, showWatermark } from "../lib/plans";
import {
  emailLayout,
  escapeHtml,
  fillTemplate,
  releaseDailySend,
  reserveDailySend,
  sendEmail,
} from "../lib/email.server";
import { signToken } from "../lib/token.server";
import { dayKey, getSettings, nextDayStart } from "./shop.server";
import { KLAVIYO_REQUEST_METRIC, klaviyoEvent } from "../lib/integrations.server";

const DAY = 24 * 60 * 60 * 1000;

export interface RequestProduct {
  id: string;
  title: string;
  handle?: string;
  image?: string | null;
}

interface OrderPayload {
  id: number | string;
  name?: string;
  email?: string | null;
  contact_email?: string | null;
  customer?: { id?: number | string; first_name?: string | null; email?: string | null } | null;
  line_items?: Array<{ product_id?: number | string | null; title?: string; name?: string }>;
  cancelled_at?: string | null;
}

/** Called from the orders/fulfilled webhook. */
export async function scheduleFromOrder(shop: string, order: OrderPayload) {
  const settings = await getSettings(shop);
  if (!settings.requestsEnabled || settings.uninstalledAt) return null;
  if (order.cancelled_at) return null;

  const email = (order.customer?.email || order.email || order.contact_email || "")
    .trim()
    .toLowerCase();
  if (!email) return null;

  const seen = new Set<string>();
  const products: RequestProduct[] = [];
  for (const item of order.line_items ?? []) {
    if (!item.product_id) continue;
    const id = String(item.product_id);
    if (seen.has(id)) continue;
    seen.add(id);
    products.push({ id, title: item.title || item.name || "Your item" });
  }
  if (!products.length) return null;

  const orderId = String(order.id);
  return db.reviewRequest.upsert({
    where: { shop_orderId: { shop, orderId } },
    create: {
      shop,
      orderId,
      orderName: order.name ?? "",
      customerId: order.customer?.id ? String(order.customer.id) : null,
      customerEmail: email,
      customerName: order.customer?.first_name ?? "",
      productIds: JSON.stringify(products),
      sendAt: new Date(Date.now() + settings.requestDelayDays * DAY),
    },
    // A second fulfillment for the same order doesn't reschedule the email.
    update: {},
  });
}

/** Mark the request as done once the customer has left a review. */
export async function completeRequest(id: string) {
  await db.reviewRequest.updateMany({
    where: { id, status: { in: ["scheduled", "sent", "reminded"] } },
    data: { status: "completed" },
  });
}

async function loadProductDetails(shop: string, products: RequestProduct[]) {
  try {
    const { admin } = await unauthenticated.admin(shop);
    const res = await admin.graphql(
      `#graphql
      query BrainBoxRequestProducts($ids: [ID!]!) {
        nodes(ids: $ids) {
          ... on Product {
            id title handle status
            featuredMedia { preview { image { url(transform: { maxWidth: 240 }) } } }
          }
        }
      }`,
      { variables: { ids: products.map((p) => `gid://shopify/Product/${p.id}`) } },
    );
    const nodes = ((await res.json()).data?.nodes ?? []) as Array<{
      id?: string;
      title?: string;
      handle?: string;
      status?: string;
      featuredMedia?: { preview?: { image?: { url?: string } | null } | null } | null;
    } | null>;
    const byId = new Map(
      nodes.filter((n) => n?.id).map((n) => [n!.id!.split("/").pop()!, n!]),
    );
    return products
      .map((p) => {
        const n = byId.get(p.id);
        if (!n) return null; // product was deleted
        return {
          id: p.id,
          title: n.title ?? p.title,
          handle: n.handle ?? "",
          image: n.featuredMedia?.preview?.image?.url ?? null,
        };
      })
      .filter(Boolean) as RequestProduct[];
  } catch (error) {
    console.error(`[requests] could not load products for ${shop}`, error);
    return products;
  }
}

export function writeReviewUrl(shop: string, requestId: string, productId: string) {
  const token = signToken({ r: requestId, p: productId });
  return `https://${shop}/apps/brainbox/write?token=${encodeURIComponent(token)}`;
}

function buildEmail(
  request: ReviewRequest,
  settings: ShopSettings,
  products: RequestProduct[],
  isReminder: boolean,
) {
  const shopName = settings.shopName || request.shop.replace(".myshopify.com", "");
  const vars = {
    shop_name: shopName,
    customer_name: request.customerName || "there",
    order_name: request.orderName,
  };
  const subject = isReminder
    ? `Reminder: ${fillTemplate(settings.emailSubject, vars)}`
    : fillTemplate(settings.emailSubject, vars);
  const heading = fillTemplate(settings.emailHeading, vars);
  const unsubscribe = unsubscribeUrl(request.shop, request.customerEmail);
  const body = fillTemplate(settings.emailBody, vars);
  const star = settings.starColor || "#FFB400";

  const items = products
    .map((p) => {
      const url = writeReviewUrl(request.shop, request.id, p.id);
      const stars = [1, 2, 3, 4, 5]
        .map(
          (n) =>
            `<a href="${url}&amp;rating=${n}" style="color:${star};font-size:30px;text-decoration:none;padding:0 2px">&#9733;</a>`,
        )
        .join("");
      return `
        <tr><td style="padding:16px 0;border-top:1px solid #eee">
          <table role="presentation" width="100%"><tr>
            ${p.image ? `<td width="88" valign="top"><img src="${escapeHtml(p.image)}" width="72" height="72" alt="" style="border-radius:8px;object-fit:cover;display:block"></td>` : ""}
            <td valign="top">
              <div style="font-weight:600;font-size:16px;margin-bottom:6px">${escapeHtml(p.title)}</div>
              <div>${stars}</div>
              <a href="${url}" style="display:inline-block;margin-top:8px;background:#111;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-size:14px">Write a review</a>
            </td>
          </tr></table>
        </td></tr>`;
    })
    .join("");

  const html = emailLayout({
    shopName,
    watermark: showWatermark(settings.plan),
    content: `
        <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(heading)}</h1>
        <p style="font-size:15px;line-height:1.55;margin:0 0 16px">${escapeHtml(body)}</p>
        <table role="presentation" width="100%">${items}</table>`,
    footer: `You're receiving this because you ordered ${escapeHtml(request.orderName || "from us")} at ${escapeHtml(shopName)}. <a href="${escapeHtml(unsubscribe)}" style="color:#999">Unsubscribe from review emails</a>`,
  });

  const text = [
    heading,
    "",
    body,
    "",
    ...products.map(
      (p) => `${p.title}: ${writeReviewUrl(request.shop, request.id, p.id)}`,
    ),
    "",
    `Unsubscribe from review emails: ${unsubscribe}`,
  ].join("\n");

  return {
    subject,
    html,
    text,
    headers: { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

/**
 * Per-shop daily counter (the columns are named for the old monthly count; they now hold the
 * UTC day and that day's sends). Free stores get FREE_DAILY_EMAILS a day, Pro is unlimited.
 * Atomically takes one send from today's allowance (no check-then-increment race between
 * the scheduler, "Send now" and other app instances).
 */
async function reserveShopEmail(settings: ShopSettings) {
  if (isPro(settings.plan)) return true;
  const key = dayKey();
  const sameDay = await db.shopSettings.updateMany({
    where: { shop: settings.shop, emailMonthKey: key, emailsSentThisMonth: { lt: FREE_DAILY_EMAILS } },
    data: { emailsSentThisMonth: { increment: 1 } },
  });
  if (sameDay.count) return true;
  // First email of a new day: reset the counter (only one caller wins).
  const newDay = await db.shopSettings.updateMany({
    where: { shop: settings.shop, emailMonthKey: { not: key } },
    data: { emailMonthKey: key, emailsSentThisMonth: 1 },
  });
  return newDay.count === 1;
}

/** Give a send back when the email could not be delivered. */
async function releaseShopEmail(settings: ShopSettings) {
  if (isPro(settings.plan)) return;
  await db.shopSettings.updateMany({
    where: { shop: settings.shop, emailMonthKey: dayKey(), emailsSentThisMonth: { gt: 0 } },
    data: { emailsSentThisMonth: { decrement: 1 } },
  });
}

type Outcome = "sent" | "busy" | "cancelled" | "completed" | "skipped" | "deferred" | "queued" | "failed";

async function deliver(request: ReviewRequest, isReminder: boolean): Promise<Outcome> {
  if (request.status === "sending") return "busy";
  // Claim the row first so two app instances never send the same email.
  const claimed = await db.reviewRequest.updateMany({
    where: { id: request.id, status: request.status },
    data: { status: "sending" },
  });
  if (!claimed.count) return "busy";
  const finish = (data: Partial<ReviewRequest>) =>
    db.reviewRequest.update({ where: { id: request.id }, data });

  try {
    return await deliverClaimed(request, isReminder, finish);
  } catch (error) {
    // Never leave a row stuck in "sending" (it would never be picked up again).
    console.error(`[requests] delivery crashed for ${request.id}`, error);
    await finish({ status: "failed", lastError: String(error).slice(0, 500) }).catch(() => {});
    return "failed";
  }
}

async function deliverClaimed(
  request: ReviewRequest,
  isReminder: boolean,
  finish: (data: Partial<ReviewRequest>) => Promise<unknown>,
): Promise<Outcome> {
  const settings = await getSettings(request.shop);
  if (settings.uninstalledAt || !settings.requestsEnabled) {
    await finish({ status: "cancelled" });
    return "cancelled";
  }
  if (await isOptedOut(request.shop, request.customerEmail)) {
    await finish({ status: "cancelled", remindAt: null, lastError: "The customer unsubscribed from review emails" });
    return "cancelled";
  }

  // Skip products the customer already reviewed.
  const reviewed = await db.review.findMany({
    where: { shop: request.shop, authorEmail: request.customerEmail },
    select: { productId: true },
  });
  const reviewedIds = new Set(reviewed.map((r) => r.productId));
  const pending = (JSON.parse(request.productIds) as RequestProduct[]).filter(
    (p) => !reviewedIds.has(p.id),
  );
  if (!pending.length) {
    await finish({ status: "completed" });
    return "completed";
  }

  // The merchant sends review requests from their own Klaviyo flow: hand over the links
  // instead of emailing. Doesn't use the BrainBox email allowance.
  if (settings.requestChannel === "klaviyo" && settings.klaviyoKey && isPro(settings.plan)) {
    const products = await loadProductDetails(request.shop, pending);
    if (!products.length) {
      await finish({ status: "cancelled" });
      return "cancelled";
    }
    await klaviyoEvent({
      key: settings.klaviyoKey,
      metric: KLAVIYO_REQUEST_METRIC,
      email: request.customerEmail,
      firstName: request.customerName || null,
      uniqueId: `request-${request.id}-${isReminder ? "reminder" : "first"}`,
      properties: {
        IsReminder: isReminder,
        OrderName: request.orderName,
        ShopName: settings.shopName || request.shop,
        Products: products.map((p) => ({
          ProductID: p.id,
          ProductName: p.title,
          ImageURL: p.image ?? null,
          ReviewURL: writeReviewUrl(request.shop, request.id, p.id),
        })),
        FirstReviewURL: writeReviewUrl(request.shop, request.id, products[0].id),
        FirstProductName: products[0].title,
      },
    });
    const now = new Date();
    await finish(
      isReminder
        ? { status: "reminded", remindedAt: now, lastError: null }
        : {
            status: "sent",
            sentAt: now,
            lastError: null,
            remindAt: settings.reminderEnabled ? new Date(now.getTime() + settings.reminderDelayDays * DAY) : null,
          },
    );
    return "sent";
  }

  // Free plan: today's allowance is used up. Nothing is lost; the email goes out tomorrow.
  if (!(await reserveShopEmail(settings))) {
    const tomorrow = nextDayStart();
    const note = `Free plan: ${FREE_DAILY_EMAILS} emails a day. This one goes out tomorrow. Pro sends without a daily limit.`;
    await finish(
      isReminder
        ? { status: "sent", remindAt: tomorrow, lastError: note }
        : { status: request.status, sendAt: tomorrow, lastError: note },
    );
    return "queued";
  }

  // App-wide daily budget (Brevo free plan). Out of budget: try again tomorrow.
  if (!(await reserveDailySend())) {
    await releaseShopEmail(settings);
    await finish({ status: request.status });
    return "deferred";
  }

  const products = await loadProductDetails(request.shop, pending);
  if (!products.length) {
    await releaseDailySend();
    await releaseShopEmail(settings);
    await finish({ status: "cancelled" });
    return "cancelled";
  }

  const message = buildEmail(request, settings, products, isReminder);
  try {
    await sendEmail({
      to: request.customerEmail,
      toName: request.customerName || null,
      ...message,
      fromName: settings.emailSenderName || settings.shopName,
      replyTo: settings.emailReplyTo || settings.shopEmail,
    });
  } catch (error) {
    console.error(`[requests] send failed for ${request.id}`, error);
    await releaseDailySend();
    await releaseShopEmail(settings);
    await finish({ status: "failed", lastError: String(error).slice(0, 500) });
    return "failed";
  }

  const now = new Date();
  await finish(
    isReminder
      ? { status: "reminded", remindedAt: now, lastError: null }
      : {
          status: "sent",
          sentAt: now,
          lastError: null,
          remindAt: settings.reminderEnabled
            ? new Date(now.getTime() + settings.reminderDelayDays * DAY)
            : null,
        },
  );
  return "sent";
}

/**
 * Send every email that is due. Pro stores go first, so when the app-wide
 * daily budget runs out it is free stores whose emails wait until tomorrow.
 */
export async function processDueRequests(limit = 200) {
  const now = new Date();
  const [due, reminders] = await Promise.all([
    db.reviewRequest.findMany({
      where: { status: "scheduled", sendAt: { lte: now } },
      orderBy: { sendAt: "asc" },
      take: limit,
    }),
    db.reviewRequest.findMany({
      where: { status: "sent", remindAt: { lte: now } },
      orderBy: { remindAt: "asc" },
      take: limit,
    }),
  ]);
  if (!due.length && !reminders.length) return {};

  const shops = [...new Set([...due, ...reminders].map((r) => r.shop))];
  const proShops = new Set(
    (
      await db.shopSettings.findMany({
        where: { shop: { in: shops }, plan: "pro" },
        select: { shop: true },
      })
    ).map((s) => s.shop),
  );
  const jobs = [
    ...due.map((r) => ({ r, reminder: false })),
    ...reminders.map((r) => ({ r, reminder: true })),
  ].sort((a, b) => Number(proShops.has(b.r.shop)) - Number(proShops.has(a.r.shop)));

  const results: Record<string, number> = {};
  for (const job of jobs) {
    const outcome = await deliver(job.r, job.reminder);
    const key = job.reminder ? `reminder_${outcome}` : outcome;
    results[key] = (results[key] ?? 0) + 1;
    if (outcome === "deferred") break; // daily budget used up
  }
  return results;
}

/** Send a request right away (the "Send now" button in the admin). */
export async function sendRequestNow(shop: string, id: string) {
  const request = await db.reviewRequest.findFirst({ where: { shop, id } });
  if (!request) return "not_found";
  if (request.status === "completed") return "completed";
  return deliver(request, false);
}
