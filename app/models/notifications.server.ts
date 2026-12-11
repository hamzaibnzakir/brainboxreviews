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
} from "../lib/email.server";
import { showWatermark } from "../lib/plans";
import { getSettings } from "./shop.server";
import { emitReviewSubmitted } from "../lib/integrations.server";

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
            <h1 style="font-size:22px;margin:0 0 12px">Thank you for your review!</h1>
            <p style="font-size:15px;line-height:1.55">Here is <strong>${escapeHtml(amount)} off</strong> your next order.</p>
            <p style="font-size:26px;font-weight:700;letter-spacing:2px;border:2px dashed #ccc;border-radius:8px;padding:14px;text-align:center">${code}</p>
            <p style="font-size:13px;color:#666">One use, valid until ${endsAt.toDateString()}.</p>
            <a href="https://${review.shop}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">Shop now</a>`,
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

export async function alertMerchant(
  settings: Settings,
  alert: { subject: string; heading: string; body: string; link: string; linkText: string },
) {
  const to = settings.alertEmail || settings.shopEmail;
  if (!to) return;
  if (!(await reserveDailySend())) return; // customer emails take priority
  try {
    await sendEmail({
      to,
      subject: `[BrainBox] ${alert.subject}`,
      text: `${alert.heading}\n\n${alert.body.replace(/<[^>]+>/g, "")}\n\n${alert.link}`,
      html: emailLayout({
        shopName: settings.shopName || settings.shop,
        watermark: false,
        content: `
          <h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(alert.heading)}</h1>
          <p style="font-size:15px;line-height:1.55">${alert.body}</p>
          <a href="${escapeHtml(alert.link)}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">${escapeHtml(alert.linkText)}</a>`,
        footer: "Change alerts in BrainBox Reviews &rarr; Settings.",
      }),
    });
  } catch (error) {
    await releaseDailySend();
    throw error;
  }
}
