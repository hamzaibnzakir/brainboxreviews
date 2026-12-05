import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { PRO_PLAN } from "../lib/plans";

// Keeps the cached plan in sync when a merchant approves, cancels or lets a
// subscription lapse, including changes made outside the app.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload } = await authenticate.webhook(request);
  const sub = (payload as { app_subscription?: { name?: string; status?: string } })
    .app_subscription;
  if (sub?.name === PRO_PLAN) {
    const plan = sub.status === "ACTIVE" ? "pro" : "free";
    await db.shopSettings.upsert({
      where: { shop },
      create: { shop, plan },
      update: { plan },
    });
  }
  return new Response();
};
