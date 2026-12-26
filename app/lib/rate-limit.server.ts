// Tiny in-memory rate limiter (per process). Good enough to stop casual
// spam; put a shared store such as Redis in front if you run many instances.
const hits = new Map<string, number[]>();

export function rateLimited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length <= max) recent.push(now); // one over is enough to say no
  hits.set(key, recent);
  if (hits.size > 10_000) {
    for (const [k, v] of hits) {
      if (!v.some((t) => now - t < windowMs)) hits.delete(k);
    }
  }
  return recent.length > max;
}

export function clientIp(request: Request) {
  // The reverse proxy copies Shopify's original X-Forwarded-For (shopper IP first) into
  // X-BB-Client-IP; plain X-Forwarded-For only holds Shopify's server address there.
  return (
    request.headers.get("x-bb-client-ip")?.split(",")[0]?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}
