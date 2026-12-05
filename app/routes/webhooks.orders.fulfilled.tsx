import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { scheduleFromOrder } from "../models/requests.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload } = await authenticate.webhook(request);
  try {
    await scheduleFromOrder(shop, payload as Parameters<typeof scheduleFromOrder>[1]);
  } catch (error) {
    console.error(`[orders/fulfilled] ${shop}`, error);
    return new Response(null, { status: 500 }); // Shopify will retry
  }
  return new Response();
};
