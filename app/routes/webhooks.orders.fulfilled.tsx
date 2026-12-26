import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhook.server";
import { scheduleFromOrder } from "../models/requests.server";
import db from "../db.server";

export const action = ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    // An order that arrives after the store's data was deleted must not start it again.
    const store = await db.shopSettings.findUnique({ where: { shop }, select: { uninstalledAt: true } });
    if (!store || store.uninstalledAt) return;
    await scheduleFromOrder(shop, payload as Parameters<typeof scheduleFromOrder>[1]);
  });
