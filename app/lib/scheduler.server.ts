import db from "../db.server";
import { withTimeout } from "./timeout";
import { processDueRequests, stopSending } from "../models/requests.server";
import { processPendingMedia } from "../models/reviews.server";
import { runQueuedImports } from "../models/imports.server";
import { processInsights } from "../models/insights.server";
import { tidyVisits } from "../models/visits.server";

// In-process background worker. Every minute it:
//  - sends due review request emails and reminders
//  - runs queued review imports
//  - copies imported photos/videos into Shopify Files and resolves CDN urls
// Also exposed as POST /jobs/run for an external cron (see README).

const INTERVAL_MS = 60 * 1000;
/** AI summaries refresh at most this often. */
const INSIGHTS_EVERY_MS = 10 * 60 * 1000;
let lastInsights = 0;
let lastTidy = 0;

declare global {
  // eslint-disable-next-line no-var
  var __brainboxScheduler: NodeJS.Timeout | undefined;
  // eslint-disable-next-line no-var
  var __brainboxJobs: { started: number; running: number; lastRun: number } | undefined;
}

const state = () => (globalThis.__brainboxJobs ??= { started: Date.now(), running: 0, lastRun: 0 });

/** A job that hangs is left behind after this long, so the next ones still run. */
const STEP_LIMIT_MS = 8 * 60 * 1000;
/** A run that never ended (it shouldn't happen) stops counting after this long. */
const RUN_LIMIT_MS = 30 * 60 * 1000;

async function pendingMedia() {
  // Uninstalled shops can't be processed; skip them so they don't fill the batch.
  const uninstalled = (
    await db.shopSettings.findMany({ where: { uninstalledAt: { not: null } }, select: { shop: true } })
  ).map((s) => s.shop);
  const waiting = await db.reviewMedia.findMany({
    where: {
      url: "",
      OR: [{ fileId: { not: null } }, { sourceUrl: { not: null } }],
      review: { shop: { notIn: uninstalled } },
    },
    select: { review: { select: { shop: true } } },
    distinct: ["reviewId"],
    take: 200,
  });
  const shops = [...new Set(waiting.map((m) => m.review.shop))];
  for (const shop of shops) {
    await processPendingMedia(shop).catch((error) => console.error(`[jobs] media of ${shop}`, error));
  }
  return shops.length;
}

export async function runBackgroundJobs() {
  const jobs = state();
  if (jobs.running && Date.now() - jobs.running < RUN_LIMIT_MS) return { skipped: "already running" };
  const run = (jobs.running = Date.now());
  const results: Record<string, unknown> = {};
  // Each job stands alone: when one fails or hangs, the others still run. Emails go first.
  const step = async (name: string, job: () => Promise<unknown>) => {
    try {
      results[name] = await withTimeout(job(), STEP_LIMIT_MS, name);
    } catch (error) {
      results[name] = `failed: ${String(error).slice(0, 200)}`;
      console.error(`[jobs] ${name} failed`, error);
    }
  };
  await step("emails", processDueRequests);
  await step("imports", runQueuedImports);
  await step("mediaShops", pendingMedia);
  if (Date.now() - lastInsights > INSIGHTS_EVERY_MS) {
    lastInsights = Date.now();
    await step("insights", processInsights);
  }
  if (Date.now() - lastTidy > 6 * 60 * 60 * 1000) {
    lastTidy = Date.now();
    await step("tidy", tidyVisits);
  }
  if (jobs.running === run) jobs.running = 0;
  jobs.lastRun = Date.now();
  return results;
}

/** For /healthz: "late" when no run has finished for a while, which means one is hanging. */
export function jobsHealth() {
  if (process.env.DISABLE_SCHEDULER === "true") return "off";
  const since = Math.max(state().lastRun, state().started);
  return Date.now() - since > RUN_LIMIT_MS ? "late" : "ok";
}

export function startScheduler() {
  if (process.env.DISABLE_SCHEDULER === "true") return;
  if (globalThis.__brainboxScheduler) return;
  globalThis.__brainboxScheduler = setInterval(runBackgroundJobs, INTERVAL_MS);
  globalThis.__brainboxScheduler.unref?.();
  setTimeout(runBackgroundJobs, 15_000).unref?.();
  // Docker asks the server to stop before a restart: finish the email being sent, start no other.
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      clearInterval(globalThis.__brainboxScheduler);
      stopSending();
    });
  }
  // A forgotten promise somewhere must not take the whole server down with it.
  process.on("unhandledRejection", (reason) => console.error("[server] unhandled rejection", reason));
}
