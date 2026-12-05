import { isPro } from "./plans";
import crypto from "node:crypto";
import { lookup } from "node:dns/promises";
import type { Review, ShopSettings } from "@prisma/client";
import { unauthenticated } from "../shopify.server";
import { isPrivateAddress } from "./importers/marketplaces.server";

// Everything BrainBox tells other tools about: Shopify Flow, Klaviyo and a plain webhook.
// Every call here is best effort: an integration failing must never lose a review.

export const FLOW_TRIGGER_HANDLE = "review-submitted";
export const KLAVIYO_REVIEW_METRIC = "BrainBox Review Submitted";
export const KLAVIYO_REQUEST_METRIC = "BrainBox Review Request";
const KLAVIYO_REVISION = "2025-10-15";

type ReviewLike = Pick<
  Review,
  | "id" | "shop" | "productId" | "productTitle" | "productHandle" | "rating" | "title" | "body"
  | "authorName" | "authorEmail" | "verified" | "status" | "source" | "orderId" | "createdAt"
> & { media?: Array<{ type: string; url: string }> };

/** Public, JSON-safe description of a review for webhooks and Klaviyo. */
export function reviewEventPayload(review: ReviewLike, shopDomain = review.shop) {
  return {
    id: review.id,
    shop: review.shop,
    rating: review.rating,
    title: review.title,
    body: review.body,
    status: review.status,
    verified_buyer: review.verified,
    reviewer_name: review.authorName,
    reviewer_email: review.authorEmail,
    order_id: review.orderId,
    product: {
      id: review.productId,
      title: review.productTitle,
      handle: review.productHandle,
      url: review.productHandle ? `https://${shopDomain}/products/${review.productHandle}` : null,
    },
    media: (review.media ?? []).filter((m) => m.url).map((m) => ({ type: m.type, url: m.url })),
    created_at: review.createdAt.toISOString(),
  };
}

// ------------------------------------------------------------------ Shopify Flow
export async function sendFlowTrigger(review: ReviewLike) {
  const { admin } = await unauthenticated.admin(review.shop);
  const res = await admin.graphql(
    `#graphql
    mutation BrainBoxFlowTrigger($handle: String!, $payload: JSON!) {
      flowTriggerReceive(handle: $handle, payload: $payload) { userErrors { field message } }
    }`,
    {
      variables: {
        handle: FLOW_TRIGGER_HANDLE,
        payload: {
          product_id: Number(review.productId),
          Rating: review.rating,
          "Review title": review.title || "",
          "Review text": review.body.slice(0, 5000),
          "Reviewer name": review.authorName,
          "Reviewer email": review.authorEmail ?? "",
          "Verified buyer": review.verified,
          "Has photos or videos": (review.media ?? []).length > 0,
          "Review status": review.status,
        },
      },
    },
  );
  const json = (await res.json()) as {
    data?: { flowTriggerReceive?: { userErrors?: Array<{ message: string }> } };
  };
  const errors = json.data?.flowTriggerReceive?.userErrors ?? [];
  if (errors.length) throw new Error(errors.map((e) => e.message).join("; "));
}

// ----------------------------------------------------------------------- Klaviyo
export async function klaviyoEvent(opts: {
  key: string;
  metric: string;
  email: string;
  firstName?: string | null;
  properties: Record<string, unknown>;
  uniqueId: string;
  time?: Date;
}) {
  const res = await fetch("https://a.klaviyo.com/api/events", {
    method: "POST",
    headers: {
      Authorization: `Klaviyo-API-Key ${opts.key}`,
      revision: KLAVIYO_REVISION,
      accept: "application/vnd.api+json",
      "content-type": "application/vnd.api+json",
    },
    body: JSON.stringify({
      data: {
        type: "event",
        attributes: {
          properties: opts.properties,
          time: (opts.time ?? new Date()).toISOString(),
          unique_id: opts.uniqueId,
          metric: { data: { type: "metric", attributes: { name: opts.metric } } },
          profile: {
            data: {
              type: "profile",
              attributes: { email: opts.email, ...(opts.firstName ? { first_name: opts.firstName } : {}) },
            },
          },
        },
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const text = (await res.text()).slice(0, 300);
    throw new Error(`Klaviyo ${res.status}: ${text}`);
  }
}

/** Checks a Klaviyo private key without changing anything in the account. */
export async function checkKlaviyoKey(key: string) {
  const res = await fetch("https://a.klaviyo.com/api/accounts", {
    headers: { Authorization: `Klaviyo-API-Key ${key}`, revision: KLAVIYO_REVISION, accept: "application/vnd.api+json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 401 || res.status === 403) return "This key was refused by Klaviyo. Use a private key with Events: write and Accounts: read access.";
  if (!res.ok) return `Klaviyo answered with an error (${res.status}). Try again in a minute.`;
  return null;
}

// ----------------------------------------------------------------------- Webhook
/** Rejects anything but a public https URL, so the app can't be pointed at internal services. */
export async function validateWebhookUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "Enter a full URL starting with https://";
  }
  if (url.protocol !== "https:") return "The webhook URL must start with https://";
  if (url.username || url.password) return "Remove the user name and password from the URL";
  if (url.port && url.port !== "443") return "Use the default https port";
  try {
    const addresses = await lookup(url.hostname, { all: true });
    if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) {
      return "This address points to a private network";
    }
  } catch {
    return "This host name can't be found";
  }
  return null;
}

export function signBody(secret: string, body: string) {
  return crypto.createHmac("sha256", secret).update(body).digest("hex");
}

export async function postWebhook(settings: Pick<ShopSettings, "webhookUrl" | "webhookSecret">, event: string, data: unknown) {
  if (!settings.webhookUrl) return;
  const problem = await validateWebhookUrl(settings.webhookUrl);
  if (problem) throw new Error(problem);
  const body = JSON.stringify({ event, sent_at: new Date().toISOString(), data });
  const res = await fetch(settings.webhookUrl, {
    method: "POST",
    redirect: "manual",
    headers: {
      "content-type": "application/json",
      "user-agent": "BrainBox-Reviews-Webhook/1.0",
      "x-brainbox-event": event,
      ...(settings.webhookSecret ? { "x-brainbox-signature": signBody(settings.webhookSecret, body) } : {}),
    },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status >= 300) throw new Error(`Webhook answered ${res.status}`);
}

// ---------------------------------------------------------------- review submitted
/** Tell every connected tool about a new review. Never throws. */
export async function emitReviewSubmitted(review: ReviewLike, settings: ShopSettings) {
  // Klaviyo, Shopify Flow and webhooks are Pro features.
  if (!isPro(settings.plan)) return;
  const payload = reviewEventPayload(review);
  const tasks: Array<[string, () => Promise<unknown>]> = [["flow", () => sendFlowTrigger(review)]];
  if (settings.klaviyoKey && review.authorEmail) {
    tasks.push([
      "klaviyo",
      () =>
        klaviyoEvent({
          key: settings.klaviyoKey!,
          metric: KLAVIYO_REVIEW_METRIC,
          email: review.authorEmail!,
          properties: {
            Rating: review.rating,
            Title: review.title,
            Body: review.body,
            ProductName: review.productTitle,
            ProductID: review.productId,
            ProductURL: payload.product.url,
            VerifiedBuyer: review.verified,
            HasMedia: payload.media.length > 0,
            Status: review.status,
          },
          uniqueId: `review-${review.id}`,
          time: review.createdAt,
        }),
    ]);
  }
  if (settings.webhookUrl) tasks.push(["webhook", () => postWebhook(settings, "review.submitted", payload)]);

  await Promise.all(
    tasks.map(([name, run]) =>
      run().catch((error) => {
        // Flow answers with an error when no workflow uses the trigger; that's normal.
        if (name !== "flow") console.warn(`[integrations] ${name} failed for ${review.shop}`, String(error).slice(0, 300));
      }),
    ),
  );
}
