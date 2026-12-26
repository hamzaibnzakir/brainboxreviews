import db from "../db.server";
import { emailConfigured, emailPaused } from "../lib/email.server";
import { jobsHealth } from "../lib/scheduler.server";
import { withTimeout } from "../lib/timeout";

// GET /healthz, used by Docker and the watchdog. 503 only when the database can't be reached;
// `jobs` and `email` tell the watchdog about trouble that the web pages wouldn't show.
export const loader = async () => {
  const email = !emailConfigured() ? "off" : emailPaused() ? "paused" : "ok";
  try {
    await withTimeout(db.$queryRaw`SELECT 1`, 4_000, "database");
    return Response.json({ ok: true, jobs: jobsHealth(), email });
  } catch {
    return Response.json({ ok: false, jobs: jobsHealth(), email }, { status: 503 });
  }
};
