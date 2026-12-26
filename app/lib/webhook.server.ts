import { createHmac, timingSafeEqual } from "node:crypto";

// Why not authenticate.webhook()? It loads the shop's offline session first and
// refreshes it when it has expired. After an uninstall that refresh is refused,
// so it answers 500 before our handler runs, and app/uninstalled and
// shop/redact never do their work. A webhook only has to be proven genuine
// (the HMAC), which doesn't need an access token.

export interface VerifiedWebhook {
  shop: string;
  topic: string;
  webhookId: string;
  /** When it happened, which can be long before it arrives. */
  triggeredAt: Date | null;
  payload: unknown;
}

const SHOP_DOMAIN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i;

function reject(status: number, reason: string): never {
  throw new Response(null, { status, statusText: reason });
}

/** Checks Shopify's signature and returns the webhook. Throws a 4xx Response otherwise. */
export async function verifyWebhook(
  request: Request,
  secret = process.env.SHOPIFY_API_SECRET || "",
): Promise<VerifiedWebhook> {
  if (request.method !== "POST") reject(405, "Method Not Allowed");

  const hmac = request.headers.get("x-shopify-hmac-sha256");
  const topic = request.headers.get("x-shopify-topic");
  const shop = request.headers.get("x-shopify-shop-domain");
  if (!hmac || !topic || !shop || !SHOP_DOMAIN.test(shop)) reject(400, "Bad Request");
  if (!secret) throw new Error("SHOPIFY_API_SECRET is not set");

  const rawBody = Buffer.from(await request.arrayBuffer());
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(hmac, "base64");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    reject(401, "Unauthorized");
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    reject(400, "Bad Request");
  }
  const at = new Date(request.headers.get("x-shopify-triggered-at") ?? "");
  return {
    shop,
    topic,
    webhookId: request.headers.get("x-shopify-webhook-id") ?? "",
    triggeredAt: Number.isNaN(at.getTime()) ? null : at,
    payload,
  };
}

/**
 * Verifies a webhook, runs the handler and logs the outcome with the reason.
 * A failing handler answers 500 so Shopify retries.
 */
export async function handleWebhook(
  request: Request,
  handler: (webhook: VerifiedWebhook) => Promise<void>,
): Promise<Response> {
  const webhook = await verifyWebhook(request);
  const label = `[webhook] ${webhook.topic} ${webhook.shop} id=${webhook.webhookId || "?"}`;
  try {
    await handler(webhook);
  } catch (error) {
    console.error(`${label} failed`, error);
    return new Response(null, { status: 500 });
  }
  console.log(`${label} ok`);
  return new Response();
}
