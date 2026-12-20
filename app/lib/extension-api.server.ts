import { shopForExtensionKey } from "../models/imports.server";
import { MARKETPLACE_IMPORTS_ENABLED } from "./plans";

// Helpers for the Chrome extension API (/api/extension/*). The extension sends
// "Authorization: Bearer bbx_..." with the key the merchant created in
// BrainBox Reviews > Import & export.

export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin") ?? "";
  return origin.startsWith("chrome-extension://")
    ? {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Max-Age": "86400",
        Vary: "Origin",
      }
    : {};
}

export function json(request: Request, data: unknown, status = 200) {
  return Response.json(data, { status, headers: corsHeaders(request) });
}

export function preflight(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export async function authExtension(request: Request) {
  // Marketplace imports are switched off, so the extension API accepts no keys.
  if (!MARKETPLACE_IMPORTS_ENABLED) return null;
  const key = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  return shopForExtensionKey(key);
}
