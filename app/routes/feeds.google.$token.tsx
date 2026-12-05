import type { LoaderFunctionArgs } from "react-router";
import db from "../db.server";
import { buildGoogleFeed } from "../lib/google-feed.server";
import { isPro } from "../lib/plans";

// GET /feeds/google/<token>.xml   Google Merchant Center product reviews feed.
// The token is a per-shop secret; it can be reset from the Integrations page.
export const loader = async ({ params }: LoaderFunctionArgs) => {
  const token = (params.token ?? "").replace(/\.xml$/, "");
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return new Response("Not found", { status: 404 });
  const settings = await db.shopSettings.findUnique({ where: { feedToken: token } });
  if (!settings || settings.uninstalledAt) return new Response("Not found", { status: 404 });
  // Google Shopping reviews are a Pro feature. An empty, valid feed keeps Merchant Center
  // from flagging errors when a store downgrades.
  if (!isPro(settings.plan)) return new Response("Not found", { status: 404 });
  try {
    const body = await buildGoogleFeed(settings.shop);
    return new Response(body, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (error) {
    console.error(`[feed] ${settings.shop}`, error);
    return new Response("Feed temporarily unavailable", { status: 503, headers: { "Retry-After": "600" } });
  }
};
