import type { ReviewRequest, ShopSettings } from "@prisma/client";
import db from "../db.server";
import { isOptedOut, unsubscribeUrl } from "../lib/unsubscribe.server";
import { unauthenticated } from "../shopify.server";
import { FREE_DAILY_EMAILS, isPro, showWatermark } from "../lib/plans";
import { requestEmail } from "../lib/email-html";
import {
  EmailError,
  emailBrand,
  emailPaused,
  fillTemplate,
  releaseDailySend,
  reserveDailySend,
  sendEmail,
} from "../lib/email.server";
import { signToken } from "../lib/token.server";
import { dayKey, FREE_LIMIT_NOTE, getSettings, nextDayStart } from "./shop.server";
import { KLAVIYO_REQUEST_METRIC, klaviyoEvent } from "../lib/integrations.server";
import { withTimeout } from "../lib/timeout";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Waiting time before each new try. The first falls inside Brevo's 15-minute duplicate check. */
const RETRY_AFTER = [2 * MINUTE, 10 * MINUTE, HOUR, 4 * HOUR, 12 * HOUR, DAY, DAY];
/** An email that has been "sending" this long was cut off by a crash or restart. */
const STUCK_AFTER = 3 * MINUTE;
/** Emails per store and run, so one store with a long queue can't hold up the others. */
const PER_SHOP = 40;
const MAX_PRODUCTS = 10;
/** Then let the other background jobs have a turn. The rest goes out in the next run. */
const RUN_TIME = 4 * MINUTE;

let stopping = false;
/** Called when the server shuts down: finish the email in hand, start no new one. */
export const stopSending = () => {
  stopping = true;
};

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
  // A second fulfillment, or the same webhook delivered twice, doesn't reschedule the email.
  await db.reviewRequest.createMany({
    data: [
      {
        shop,
        orderId,
        orderName: order.name ?? "",
        customerId: order.customer?.id ? String(order.customer.id) : null,
        customerEmail: email,
        customerName: order.customer?.first_name ?? "",
        productIds: JSON.stringify(products),
        sendAt: new Date(Date.now() + settings.requestDelayDays * DAY),
      },
    ],
    skipDuplicates: true,
  });
  return db.reviewRequest.findUnique({ where: { shop_orderId: { shop, orderId } } });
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
    // Includes renewing the store's access token, which can hang just as well.
    const asked = unauthenticated.admin(shop).then(({ admin }) => admin.graphql(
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
    ));
    const data = (await withTimeout(asked.then((r) => r.json()), 15_000, "product details")).data;
    // No answer isn't the same as "these products were deleted", which cancels the email.
    if (!Array.isArray(data?.nodes)) throw new Error("no products in the response");
    const nodes = data.nodes as Array<{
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
  const watermark = showWatermark(settings.plan);

  const html = requestEmail({
    shopName,
    orderName: request.orderName,
    heading,
    body,
    star: settings.starColor,
    products: products.map((p) => ({ title: p.title, image: p.image, url: writeReviewUrl(request.shop, request.id, p.id) })),
    unsubscribe,
    isReminder,
    watermark,
    brand: emailBrand(),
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
    ...(watermark ? ["", "Powered by BrainBox Reviews"] : []),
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
  const takeOne = async () =>
    (
      await db.shopSettings.updateMany({
        where: { shop: settings.shop, emailMonthKey: key, emailsSentThisMonth: { lt: FREE_DAILY_EMAILS } },
        data: { emailsSentThisMonth: { increment: 1 } },
      })
    ).count === 1;
  if (await takeOne()) return true;
  // First email of a new day: reset the counter (only one caller wins).
  const newDay = await db.shopSettings.updateMany({
    where: { shop: settings.shop, emailMonthKey: { not: key } },
    data: { emailMonthKey: key, emailsSentThisMonth: 1 },
  });
  // If another email just started the new day, there is a place left for this one too.
  return newDay.count === 1 || takeOne();
}

/** Give a send back when the email could not be delivered. */
async function releaseShopEmail(settings: ShopSettings) {
  if (isPro(settings.plan)) return;
  await db.shopSettings.updateMany({
    where: { shop: settings.shop, emailMonthKey: dayKey(), emailsSentThisMonth: { gt: 0 } },
    data: { emailsSentThisMonth: { decrement: 1 } },
  });
}

type Outcome = "sent" | "busy" | "cancelled" | "completed" | "skipped" | "deferred" | "queued" | "retry" | "paused" | "failed";

/**
 * What to do with an email that didn't go out. Problems that pass are tried again, later each
 * time; only an address that can't work, or a week of failed tries, ends as "failed".
 */
async function afterFailure(
  request: ReviewRequest,
  isReminder: boolean,
  error: unknown,
  finish: (data: Partial<ReviewRequest>) => Promise<unknown>,
): Promise<Outcome> {
  const kind = error instanceof EmailError ? error.kind : "retry";
  // Where the email goes back to in the queue.
  const due = (at: Date) => (isReminder ? { status: "sent", remindAt: at } : { status: "scheduled", sendAt: at });
  if (kind === "provider") {
    // Nothing is wrong with this email. Leave it due, so it goes out as soon as sending works again.
    await finish({ ...due(new Date()), lastError: "Waiting: our email service has a problem. It will be sent as soon as that is fixed." });
    return "paused";
  }
  const attempts = request.attempts + 1;
  // Brevo recognises a repeat for 15 minutes. If it still isn't clear by then whether the email went
  // out, more tries could mean more copies in the customer's inbox.
  const unclear = error instanceof EmailError && error.unsure && attempts >= 3;
  const wait = RETRY_AFTER[attempts - 1];
  if (kind === "refused" || !wait || unclear) {
    await finish({
      status: "failed",
      attempts,
      lastError:
        kind === "refused"
          ? "The email service refused this address. Check it for typos."
          : unclear
            ? 'We couldn\'t confirm that this email went out. If the customer didn\'t get it, use "Send now".'
          : `Not delivered after ${attempts} tries over a few days. Use "Send now" to try again.`,
    });
    return "failed";
  }
  await finish({ ...due(new Date(Date.now() + wait)), attempts, lastError: `Delayed: try ${attempts} didn't go through. We'll try again.` });
  return "retry";
}

async function deliver(request: ReviewRequest, isReminder: boolean): Promise<Outcome> {
  if (request.status === "sending") return "busy";
  // Claim the row first so two app instances never send the same email.
  const claimed = await db.reviewRequest.updateMany({
    where: { id: request.id, status: request.status },
    data: { status: "sending", claimedAt: new Date() },
  });
  if (!claimed.count) return "busy";
  const finish = (data: Partial<ReviewRequest>) =>
    db.reviewRequest.updateMany({ where: { id: request.id }, data: { ...data, claimedAt: null } });

  try {
    return await deliverClaimed(request, isReminder, finish);
  } catch (error) {
    // If the database is away too, the row stays "sending" and recoverStuck() picks it up.
    console.error(`[requests] delivery crashed for ${request.id}`, error);
    return afterFailure(request, isReminder, error, finish).catch(() => "retry" as const);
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
  if (isReminder && !settings.reminderEnabled) {
    await finish({ status: "sent", remindAt: null });
    return "skipped";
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
        ? { status: "reminded", remindedAt: now, lastError: null, attempts: 0 }
        : {
            status: "sent",
            sentAt: now,
            lastError: null,
            attempts: 0,
            remindAt: settings.reminderEnabled ? new Date(now.getTime() + settings.reminderDelayDays * DAY) : null,
          },
    );
    return "sent";
  }

  // Free plan: today's allowance is used up. Nothing is lost; the email goes out tomorrow.
  if (!(await reserveShopEmail(settings))) {
    const tomorrow = nextDayStart();
    const note = `${FREE_LIMIT_NOTE} ${FREE_DAILY_EMAILS} emails a day. This one goes out tomorrow. Pro sends without a daily limit.`;
    await finish(
      isReminder
        ? { status: "sent", remindAt: tomorrow, lastError: note }
        : { status: "scheduled", sendAt: tomorrow, lastError: note },
    );
    return "queued";
  }

  // App-wide daily budget (Brevo free plan). Out of budget: try again tomorrow.
  if (!(await reserveDailySend())) {
    await releaseShopEmail(settings);
    await finish({ status: isReminder ? "sent" : "scheduled" });
    return "deferred";
  }

  const products = await loadProductDetails(request.shop, pending);
  if (!products.length) {
    await releaseDailySend();
    await releaseShopEmail(settings);
    await finish({ status: "cancelled" });
    return "cancelled";
  }

  // A very long email gets cut off by Gmail. The review page links to the rest of the order.
  const message = buildEmail(request, settings, products.slice(0, MAX_PRODUCTS), isReminder);
  try {
    await sendEmail({
      to: request.customerEmail,
      toName: request.customerName || null,
      ...message,
      fromName: settings.emailSenderName || settings.shopName,
      replyTo: settings.emailReplyTo || settings.shopEmail,
      // sentAt keeps a deliberate "Send now" for an email that already went out from counting as a duplicate.
      key: `${request.id}:${isReminder ? "reminder" : "first"}:${request.sentAt?.getTime() ?? 0}`,
    });
  } catch (error) {
    console.error(`[requests] send failed for ${request.id}: ${error instanceof Error ? error.message : error}`);
    await releaseDailySend();
    await releaseShopEmail(settings);
    return afterFailure(request, isReminder, error, finish);
  }

  const now = new Date();
  await finish(
    isReminder
      ? { status: "reminded", remindedAt: now, lastError: null, attempts: 0 }
      : {
          status: "sent",
          sentAt: now,
          lastError: null,
          attempts: 0,
          remindAt: settings.reminderEnabled
            ? new Date(now.getTime() + settings.reminderDelayDays * DAY)
            : null,
        },
  );
  return "sent";
}

/**
 * Puts emails back in the queue that were being sent when the server crashed or restarted.
 * If the email had in fact gone out, Brevo recognises its key and doesn't send it again.
 */
export async function recoverStuck() {
  const stuck = {
    status: "sending",
    OR: [{ claimedAt: null }, { claimedAt: { lt: new Date(Date.now() - STUCK_AFTER) } }],
  };
  const [first, reminders] = await db.$transaction([
    db.reviewRequest.updateMany({ where: { ...stuck, sentAt: null }, data: { status: "scheduled", claimedAt: null } }),
    db.reviewRequest.updateMany({ where: { ...stuck, sentAt: { not: null } }, data: { status: "sent", claimedAt: null } }),
  ]);
  const count = first.count + reminders.count;
  if (count) console.warn(`[requests] put ${count} interrupted email(s) back in the queue`);
  return count;
}

/** Oldest due emails of every store that has any, at most PER_SHOP each. */
async function dueNow(now: Date) {
  const kinds = [
    { reminder: false, where: { status: "scheduled", sendAt: { lte: now } }, orderBy: { sendAt: "asc" as const } },
    { reminder: true, where: { status: "sent", remindAt: { lte: now } }, orderBy: { remindAt: "asc" as const } },
  ];
  const jobs: Array<{ r: ReviewRequest; reminder: boolean; turn: number }> = [];
  for (const { reminder, where, orderBy } of kinds) {
    const shops = await db.reviewRequest.groupBy({ by: ["shop"], where });
    for (const { shop } of shops) {
      const rows = await db.reviewRequest.findMany({ where: { ...where, shop }, orderBy, take: PER_SHOP });
      rows.forEach((r, turn) => jobs.push({ r, reminder, turn }));
    }
  }
  return jobs;
}

/**
 * Send every email that is due. Stores take turns. Pro stores go first, so when the app-wide
 * daily budget runs out it is free stores whose emails wait until tomorrow.
 */
export async function processDueRequests() {
  const recovered = await recoverStuck();
  const results: Record<string, number> = recovered ? { recovered } : {};
  const jobs = await dueNow(new Date());
  if (!jobs.length) return results;
  const shops = [...new Set(jobs.map((j) => j.r.shop))];
  const proShops = await db.shopSettings.findMany({
    where: { shop: { in: shops }, plan: "pro" },
    select: { shop: true, requestChannel: true, klaviyoKey: true },
  });
  const pro = new Set(proShops.map((s) => s.shop));
  // These stores send through their own Klaviyo account, so trouble with ours doesn't concern them.
  const own = new Set(proShops.filter((s) => s.requestChannel === "klaviyo" && s.klaviyoKey).map((s) => s.shop));
  let ours = !emailPaused();
  if (!ours) results.paused = 1;
  jobs.sort((a, b) => Number(pro.has(b.r.shop)) - Number(pro.has(a.r.shop)) || a.turn - b.turn);

  const end = Date.now() + RUN_TIME;
  for (const job of jobs) {
    if (stopping || Date.now() > end) break;
    if (!ours && !own.has(job.r.shop)) continue;
    const outcome = await deliver(job.r, job.reminder);
    const key = job.reminder ? `reminder_${outcome}` : outcome;
    results[key] = (results[key] ?? 0) + 1;
    // Daily budget used up, or no email can be sent right now.
    if (outcome === "deferred" || outcome === "paused") ours = false;
  }
  return results;
}

/** Send a request right away (the "Send now" button in the admin). */
export async function sendRequestNow(shop: string, id: string) {
  const request = await db.reviewRequest.findFirst({ where: { shop, id } });
  if (!request) return "not_found";
  if (request.status === "completed") return "completed";
  // A second click, or a page that was open while the email went out.
  if (request.status === "sent" || request.status === "reminded") return "already_sent";
  return deliver(request, false);
}
