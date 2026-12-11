import { REWARDS_ENABLED } from "../lib/plans";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate, unauthenticated } from "../shopify.server";
import db from "../db.server";
import { getSettings } from "../models/shop.server";
import { writeReviewUrl, type RequestProduct } from "../models/requests.server";
import { clientIp, rateLimited } from "../lib/rate-limit.server";

// POST /api/order-prompt  { orderId }  from the BrainBox block on the customer account
// Order status page. Returns review links for the order's products once it's fulfilled.
// Only the customer who placed the order gets links (session token `sub` must match), so the
// links can carry the Verified buyer badge.

type Prompt =
  | { state: "off" }
  | { state: "waiting"; reward: string | null; rewardTrigger: string }
  | { state: "done" }
  | { state: "ready"; reward: string | null; rewardTrigger: string; products: Array<{ id: string; title: string; image: string | null; url: string }> };

const numeric = (gid: unknown) => String(gid ?? "").split("/").pop()!.replace(/\D/g, "");

export const loader = async ({ request }: LoaderFunctionArgs) => {
  // CORS preflight from the extension sandbox.
  const { cors } = await authenticate.public.customerAccount(request);
  return cors(new Response(null, { status: 204 }));
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { sessionToken, cors } = await authenticate.public.customerAccount(request);
  const reply = (body: Prompt | { error: string }, status = 200) => cors(Response.json(body, { status }));

  const shop = String(sessionToken.dest ?? "").replace(/^https:\/\//, "");
  const customerId = numeric(sessionToken.sub);
  if (!shop || !customerId) return reply({ state: "off" });
  if (rateLimited(`order-prompt:${shop}:${clientIp(request)}`, 30, 60 * 1000)) return reply({ error: "Too many requests" }, 429);

  let body: { orderId?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return reply({ error: "Invalid body" }, 400);
  }
  const orderId = numeric(body.orderId);
  if (!orderId) return reply({ error: "Missing order" }, 400);

  const settings = await getSettings(shop);
  if (!settings.checkoutPrompt || settings.uninstalledAt) return reply({ state: "off" });
  const reward = (REWARDS_ENABLED && settings.rewardEnabled)
    ? settings.rewardType === "fixed"
      ? `${settings.rewardValue.toFixed(2)} ${settings.currencyCode}`
      : `${settings.rewardValue}%`
    : null;

  let req = await db.reviewRequest.findUnique({ where: { shop_orderId: { shop, orderId } } });
  if (req && req.customerId && req.customerId !== customerId) return reply({ state: "off" });

  if (!req || !req.customerId) {
    // No request yet (emails off, or a guest checkout): check the order with Shopify.
    const order = await loadOrder(shop, orderId);
    if (!order || order.customerId !== customerId || order.cancelled) return reply({ state: "off" });
    if (!order.fulfilled || !order.products.length) return reply({ state: "waiting", reward, rewardTrigger: settings.rewardTrigger });
    req = req
      ? await db.reviewRequest.update({ where: { id: req.id }, data: { customerId } })
      : await db.reviewRequest.create({
          data: {
            shop,
            orderId,
            orderName: order.name,
            customerId,
            customerEmail: order.email,
            customerName: order.firstName,
            productIds: JSON.stringify(order.products),
            // No email for this one: the customer reviews from the order page.
            status: "skipped",
            sendAt: new Date(),
          },
        });
  }

  const products = JSON.parse(req.productIds) as RequestProduct[];
  const reviewed = new Set(
    (
      await db.review.findMany({
        where: { shop, orderId, productId: { in: products.map((p) => p.id) } },
        select: { productId: true },
      })
    ).map((r) => r.productId),
  );
  const open = products.filter((p) => !reviewed.has(p.id));
  if (!open.length) return reply({ state: "done" });

  return reply({
    state: "ready",
    reward,
    rewardTrigger: settings.rewardTrigger,
    products: open.slice(0, 10).map((p) => ({
      id: p.id,
      title: p.title,
      image: p.image ?? null,
      url: writeReviewUrl(shop, req!.id, p.id),
    })),
  });
};

async function loadOrder(shop: string, orderId: string) {
  try {
    const { admin } = await unauthenticated.admin(shop);
    const res = await admin.graphql(
      `#graphql
      query BrainBoxOrderPrompt($id: ID!) {
        order(id: $id) {
          name
          email
          cancelledAt
          displayFulfillmentStatus
          customer { id firstName }
          lineItems(first: 50) {
            nodes {
              product { id title handle featuredMedia { preview { image { url(transform: { maxWidth: 160 }) } } } }
            }
          }
        }
      }`,
      { variables: { id: `gid://shopify/Order/${orderId}` } },
    );
    const o = (await res.json()).data?.order as
      | {
          name: string;
          email: string | null;
          cancelledAt: string | null;
          displayFulfillmentStatus: string;
          customer: { id: string; firstName: string | null } | null;
          lineItems: {
            nodes: Array<{
              product: { id: string; title: string; handle: string; featuredMedia?: { preview?: { image?: { url?: string } | null } | null } | null } | null;
            }>;
          };
        }
      | null;
    if (!o) return null;
    const seen = new Set<string>();
    const products: RequestProduct[] = [];
    for (const n of o.lineItems.nodes) {
      if (!n.product) continue;
      const id = numeric(n.product.id);
      if (seen.has(id)) continue;
      seen.add(id);
      products.push({ id, title: n.product.title, handle: n.product.handle, image: n.product.featuredMedia?.preview?.image?.url ?? null });
    }
    return {
      name: o.name,
      email: (o.email ?? "").toLowerCase(),
      firstName: o.customer?.firstName ?? "",
      customerId: numeric(o.customer?.id),
      cancelled: Boolean(o.cancelledAt),
      fulfilled: o.displayFulfillmentStatus === "FULFILLED",
      products,
    };
  } catch (error) {
    console.error(`[order-prompt] could not load order for ${shop}`, error);
    return null;
  }
}
