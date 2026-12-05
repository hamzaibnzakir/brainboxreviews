import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authExtension, json, preflight } from "../lib/extension-api.server";

// GET /api/extension/ping  -> which store this key belongs to
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const settings = await authExtension(request);
  if (!settings) return json(request, { ok: false, error: "Invalid connection key" }, 401);
  return json(request, { ok: true, shop: settings.shop, shopName: settings.shopName ?? settings.shop });
};

export const action = async ({ request }: ActionFunctionArgs) =>
  request.method === "OPTIONS" ? preflight(request) : json(request, { error: "Method Not Allowed" }, 405);
