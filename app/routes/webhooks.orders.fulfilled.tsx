import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhook.server";
import { scheduleFromOrder } from "../models/requests.server";

export const action = ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    await scheduleFromOrder(shop, payload as Parameters<typeof scheduleFromOrder>[1]);
  });
