import type { ActionFunctionArgs } from "react-router";
import { handleWebhook } from "../lib/webhook.server";
import db from "../db.server";

export const action = ({ request }: ActionFunctionArgs) =>
  handleWebhook(request, async ({ shop, payload }) => {
    const current = (payload as { current?: string[] }).current ?? [];
    // updateMany: the session may already be gone if the shop uninstalled.
    await db.session.updateMany({
      where: { shop, isOnline: false },
      data: { scope: current.toString() },
    });
  });
