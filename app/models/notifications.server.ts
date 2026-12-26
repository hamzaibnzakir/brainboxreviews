import { REWARDS_ENABLED } from "../lib/plans";
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import db from "../db.server";
import { unauthenticated } from "../shopify.server";
import {
  emailLayout,
  escapeHtml,
  releaseDailySend,
  reserveDailySend,
  sendEmail,
  sendWithRetries,
} from "../lib/email.server";
import { emailButton } from "../lib/email-html";
import { showWatermark } from "../lib/plans";
import { getSettings } from "./shop.server";
import { emitReviewSubmitted } from "../lib/integrations.server";
import { rateLimited } from "../lib/rate-limit.server";

/**
 * Runs after a customer submits a review (and its media is attached):
 *  - gives a discount code reward if the shop has rewards on
 *  - alerts the merchant about low ratings
 * Never throws: a failure here must not lose the review.
 */
export async function afterReviewSubmitted(reviewId: string) {
  const review = await db.review.findUnique({
    where: { id: reviewId },
    include: { media: true, reward: true },
  });
  if (!review) return { reward: null };
  const settings = await getSettings(review.shop);
  let reward: string | null = null;

  try {
    reward = await maybeReward(review, settings);
  } catch (error) {
    console.error(`[reward] ${review.shop} review ${reviewId}`, error);
  }

  try {
    if (settings.alertsEnabled && review.rating <= settings.alertMaxRating) {
      await alertMerchant(settings, {
        about: "review",
        subject: `New ${review.rating}★ review on ${review.productTitle || "a product"}`,
        heading: `${"★".repeat(review.rating)}${"☆".repeat(5 - review.rating)} from ${review.authorName}`,
        body: `${review.title ? `<strong>${escapeHtml(review.title)}</strong><br>` : ""}${escapeHtml(review.body)}`,
        link: `https://admin.shopify.com/store/${review.shop.replace(".myshopify.com", "")}/apps/${process.env.SHOPIFY_API_KEY}/app/reviews/${review.id}`,
        linkText: review.status === "pending" ? "Approve or reply" : "Reply to this review",
      });
    }
  } catch (error) {
    console.error(`[alert] ${review.shop} review ${reviewId}`, error);
  }

  await emitReviewSubmitted(review, settings);

  return { reward };
}

type ReviewWithMedia = Prisma.ReviewGetPayload<{ include: { media: true; reward: true } }>;
type Settings = Awaited<ReturnType<typeof getSettings>>;

async function maybeReward(review: ReviewWithMedia, settings: Settings) {
  if (!REWARDS_ENABLED || !settings.rewardEnabled || review.reward || !review.authorEmail) return null;
  const hasPhoto = review.media.some((m) => m.type === "image");
  const hasVideo = review.media.some((m) => m.type === "video");
  const qualifies =
    settings.rewardTrigger === "any" ||
    (settings.rewardTrigger === "media" && (hasPhoto || hasVideo)) ||
    (settings.rewardTrigger === "video" && hasVideo);
  if (!qualifies) return null;

  // One reward per email per shop, so nobody farms codes with many reviews.
  const earlier = await db.rewardCode.findFirst({
    where: { shop: review.shop, email: review.authorEmail },
  });
  if (earlier) return null;

  const code = `THANKS-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const { admin } = await unauthenticated.admin(review.shop);
  const endsAt = new Date(Date.now() + settings.rewardExpiryDays * 86_400_000);
  const value =
    settings.rewardType === "fixed"
      ? { discountAmount: { amount: settings.rewardValue.toFixed(2), appliesOnEachItem: false } }
      : { percentage: Math.min(100, Math.max(1, settings.rewardValue)) / 100 };

  const res = await admin.graphql(
    `#graphql
    mutation BrainBoxReward($discount: DiscountCodeBasicInput!) {
      discountCodeBasicCreate(basicCodeDiscount: $discount) {
        codeDiscountNode { id }
        userErrors { field message }
      }
    }`,
    {
      variables: {
        discount: {
          title: `BrainBox review reward ${code}`,
          code,
          startsAt: new Date().toISOString(),
          endsAt: endsAt.toISOString(),
          context: { all: "ALL" },
          customerGets: { value, items: { all: true } },
          usageLimit: 1,
          appliesOncePerCustomer: true,
        },
      },
    },
  );
  const json = await res.json();
  const result = json.data?.discountCodeBasicCreate;
  if (!result?.codeDiscountNode?.id) {
    throw new Error(`discount create failed: ${JSON.stringify(result?.userErrors ?? (json as { errors?: unknown }).errors)}`);
  }

  const reward = await db.rewardCode.create({
    data: {
      shop: review.shop,
      reviewId: review.id,
      code,
      discountId: result.codeDiscountNode.id,
      email: review.authorEmail,
    },
  });

  // Email the code too (the storefront also shows it right after submitting).
  const shopName = settings.shopName || review.shop;
  const amount =
    settings.rewardType === "fixed"
      ? `${settings.rewardValue.toFixed(2)} ${settings.currencyCode}`
      : `${settings.rewardValue}%`;
  if (await reserveDailySend()) {
    try {
      await sendEmail({
        to: review.authorEmail,
        toName: review.authorName,
        fromName: settings.emailSenderName || shopName,
        replyTo: settings.emailReplyTo || settings.shopEmail,
        subject: `Thanks for your review! Here's ${amount} off`,
        text: `Thanks for reviewing ${review.productTitle}. Use code ${code} for ${amount} off your next order at ${shopName}. Valid until ${endsAt.toDateString()}.`,
        html: emailLayout({
          shopName,
          watermark: showWatermark(settings.plan),
          content: `
            <h1 style="font-size:26px;line-height:32px;margin:0 0 10px">Thank you for your review!</h1>
            <p style="margin:0 0 16px">Here is <strong>${escapeHtml(amount)} off</strong> your next order.</p>
            <p style="font-size:26px;font-weight:700;letter-spacing:2px;border:2px dashed #ccc;border-radius:8px;padding:14px;text-align:center;margin:0 0 12px">${code}</p>
            <p class="bb-soft" style="font-size:13px;color:#5f5f66;margin:0 0 20px">One use, valid until ${endsAt.toDateString()}.</p>
            ${emailButton(`https://${review.shop}`, "Shop now")}`,
          footer: `You received this because you reviewed ${escapeHtml(review.productTitle)} at ${escapeHtml(shopName)}.`,
        }),
      });
      await db.rewardCode.update({ where: { id: reward.id }, data: { emailedAt: new Date() } });
    } catch (error) {
      await releaseDailySend();
      console.error(`[reward] email failed for ${review.id}`, error);
    }
  }
  return code;
}

/** Per store. Counted apart, so junk questions can't silence the alerts about bad reviews. */
const ALERTS_A_DAY = { review: 30, question: 10 };

/** The alert's HTML as plain text. */
const plain = (html: string) =>
  html
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");

export async function alertMerchant(
  settings: Settings,
  alert: { about: "review" | "question"; subject: string; heading: string; body: string; link: string; linkText: string },
) {
  const to = settings.alertEmail || settings.shopEmail;
  if (!to) return;
  // All stores share one daily email budget. Someone posting dozens of questions must not use it up.
  if (rateLimited(`alert:${alert.about}:${settings.shop}`, ALERTS_A_DAY[alert.about], 24 * 60 * 60 * 1000)) return;
  if (!(await reserveDailySend())) return; // customer emails take priority
  const key = `alert:${settings.shop}:${alert.link}:${alert.subject}:${alert.heading}:${alert.body}`;
  try {
    await sendWithRetries({
      key,
      to,
      subject: `[BrainBox] ${alert.subject}`,
      text: `${alert.heading}\n\n${plain(alert.body)}\n\n${alert.link}`,
      html: emailLayout({
        shopName: settings.shopName || settings.shop,
        watermark: false,
        content: `
          <h1 style="font-size:22px;line-height:28px;margin:0 0 10px">${escapeHtml(alert.heading)}</h1>
          <p style="margin:0 0 22px">${alert.body}</p>
          ${emailButton(alert.link, alert.linkText)}`,
        footer: "Change alerts in BrainBox Reviews &rarr; Settings.",
      }),
    });
  } catch (error) {
    await releaseDailySend();
    throw error;
  }
}
