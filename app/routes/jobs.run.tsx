import type { ActionFunctionArgs } from "react-router";
import crypto from "node:crypto";
import { runBackgroundJobs } from "../lib/scheduler.server";

// POST /jobs/run with header "Authorization: Bearer $CRON_SECRET".
// Optional: the app already runs these jobs every minute in-process.
export const action = async ({ request }: ActionFunctionArgs) => {
  const secret = Buffer.from(process.env.CRON_SECRET ?? "");
  const given = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const ok = secret.length > 0 && given.length === secret.length && crypto.timingSafeEqual(given, secret);
  if (!ok) return new Response("Unauthorized", { status: 401 });
  return Response.json({ ok: true, results: await runBackgroundJobs() });
};

export const loader = () => new Response("Method Not Allowed", { status: 405 });
