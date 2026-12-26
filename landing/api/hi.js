// Passes visits on to our own server and adds the place, which only Vercel knows. Nothing is kept here.
export const config = { runtime: "edge" };
const TO = "https://app.reviews.brainboxecomlab.com/hi";

export default async function handler(request) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const body = await request.text();
  if (!body || body.length > 16000) return new Response(null, { status: 413 });
  const h = request.headers;
  const place = (name) => h.get("x-vercel-ip-" + name) || "";
  try {
    await fetch(TO, {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "text/plain",
        "x-bb-ip": h.get("x-real-ip") || "",
        "x-bb-agent": h.get("user-agent") || "",
        "x-bb-country": place("country"),
        "x-bb-region": place("country-region"),
        "x-bb-city": place("city"),
        "x-bb-lat": place("latitude"),
        "x-bb-lon": place("longitude"),
      },
      body,
    });
  } catch {
    // A visit that isn't counted is no reason to bother the visitor.
  }
  return new Response(null, { status: 204 });
}
