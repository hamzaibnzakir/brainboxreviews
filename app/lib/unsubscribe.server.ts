import crypto from "node:crypto";
import db from "../db.server";
import { signToken, verifyToken } from "./token.server";

// Unsubscribe from a shop's review request emails. The link carries a signed token with the
// shop and a hash of the address; the opt-out table stores only that hash.

export function emailHash(email: string) {
  return crypto.createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

export function unsubscribeUrl(shop: string, email: string) {
  const base = (process.env.SHOPIFY_APP_URL || "https://app.reviews.brainboxecomlab.com").replace(/\/$/, "");
  return `${base}/unsubscribe?token=${encodeURIComponent(signToken({ s: shop, h: emailHash(email) }))}`;
}

export function readUnsubscribeToken(token: string | null) {
  const data = verifyToken<{ s?: string; h?: string }>(token);
  if (!data?.s || !data.h || !/^[a-f0-9]{64}$/.test(data.h)) return null;
  return { shop: data.s, hash: data.h };
}

export async function optOut(shop: string, hash: string) {
  // Mail apps may send the one-click request twice at the same time.
  await db.emailOptOut.createMany({ data: [{ shop, emailHash: hash }], skipDuplicates: true });
}

export async function isOptedOut(shop: string, email: string) {
  const row = await db.emailOptOut.findUnique({ where: { shop_emailHash: { shop, emailHash: emailHash(email) } } });
  return Boolean(row);
}
