import type { ActionFunctionArgs } from "react-router";
import { recordHit } from "../models/visits.server";

// POST /hi: visits to our own website, passed on by landing/api/hi.js, which adds the place.
// Whatever happens here, the visitor's page doesn't wait for it and never sees an error.
const MAX = 16_000;

export const action = async ({ request }: ActionFunctionArgs) => {
  const h = request.headers;
  try {
    if (Number(h.get("content-length")) > MAX) return new Response(null, { status: 413 });
    const body = await request.text();
    if (body.length > MAX) return new Response(null, { status: 413 });
    const word = (name: string) => {
      try {
        return decodeURIComponent(h.get(name) ?? "");
      } catch {
        return "";
      }
    };
    const number = (name: string) => (h.get(name) ? Number(h.get(name)) : undefined);
    const result = await recordHit({
      ip: h.get("x-bb-ip") || h.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown",
      agent: (h.get("x-bb-agent") || h.get("user-agent") || "").slice(0, 400),
      country: word("x-bb-country"),
      region: word("x-bb-region"),
      city: word("x-bb-city"),
      lat: number("x-bb-lat"),
      lon: number("x-bb-lon"),
      body,
    });
    return new Response(null, { status: result === "invalid" ? 400 : result === "limited" ? 429 : 204 });
  } catch (error) {
    console.error("[hi]", String(error).slice(0, 300));
    return new Response(null, { status: 204 });
  }
};
export const loader = () => new Response(null, { status: 405 });
