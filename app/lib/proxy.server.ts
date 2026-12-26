import { createHmac, timingSafeEqual } from "node:crypto";

// Why not authenticate.public.appProxy()? It also loads the shop's access token and renews it when
// it has expired, on every shopper's request. When that renewal fails, reviews disappear from the
// store and submitted reviews are lost, although none of this needs a token. Shopify's signature
// proves that a request is genuine.

const SHOP_DOMAIN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i;
const MAX_AGE_S = 90;
/** Values Shopify sends once. A repeat means somebody added their own. */
const SINGLE = ["shop", "signature", "timestamp"];

/** Does the signature belong to exactly these parameters? */
export function proxySignatureValid(params: URLSearchParams, secret: string) {
  const given = params.get("signature") ?? "";
  if (!secret || !/^[a-f0-9]{64}$/i.test(given) || SINGLE.some((key) => params.getAll(key).length > 1)) return false;
  const pairs = [...new Set(params.keys())]
    .filter((key) => key !== "signature")
    .map((key) => [key, params.getAll(key).join(",")] as const);
  const expected = (order: (a: string, b: string) => number) =>
    createHmac("sha256", secret)
      .update([...pairs].sort(([a], [b]) => order(a, b)).map(([key, value]) => `${key}=${value}`).join(""))
      .digest();
  const received = Buffer.from(given, "hex");
  // Shopify sorts by character code; its own library sorts by locale. They differ for keys like a_b and aB.
  return [(a: string, b: string) => (a < b ? -1 : 1), (a: string, b: string) => a.localeCompare(b)].some((order) =>
    timingSafeEqual(received, expected(order)),
  );
}

/** Checks that Shopify passed on this storefront request. Returns the shop, or throws a 400 Response. */
export function verifyProxy(request: Request, secret = process.env.SHOPIFY_API_SECRET || "") {
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop") ?? "";
  const age = Math.abs(Date.now() / 1000 - Number(url.searchParams.get("timestamp") || NaN));
  if (!SHOP_DOMAIN.test(shop) || !(age <= MAX_AGE_S) || !proxySignatureValid(url.searchParams, secret)) {
    throw new Response(null, { status: 400, statusText: "Bad Request" });
  }
  return { shop, url };
}

/** A page that Shopify renders as Liquid inside the store's theme. */
export function liquid(body: string) {
  // Same as Shopify's helper: relative links through the proxy need a trailing slash.
  const page = body
    .replace(/<(form[^>]+)action="(\/[^"?]+)(\?[^"]+)?">/g, '<$1action="$2/$3">')
    .replace(/<(a[^>]+)href="(\/[^"?]+)(\?[^"]+)?">/g, '<$1href="$2/$3">');
  return new Response(page, { headers: { "Content-Type": "application/liquid" } });
}
