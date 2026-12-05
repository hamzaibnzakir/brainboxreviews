import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authExtension, json, preflight } from "../lib/extension-api.server";
import { searchProducts } from "../models/imports.server";

// GET /api/extension/products?q=shirt
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const settings = await authExtension(request);
  if (!settings) return json(request, { ok: false, error: "Invalid connection key" }, 401);
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 100) ?? "";
  try {
    return json(request, { ok: true, products: await searchProducts(settings.shop, q) });
  } catch (error) {
    console.error("[extension] product search failed", error);
    return json(request, { ok: false, error: "Could not search products. Open the app in Shopify once, then retry." }, 502);
  }
};

export const action = async ({ request }: ActionFunctionArgs) =>
  request.method === "OPTIONS" ? preflight(request) : json(request, { error: "Method Not Allowed" }, 405);
