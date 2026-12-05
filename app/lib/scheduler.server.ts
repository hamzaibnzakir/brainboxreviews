import db from "../db.server";
import { processDueRequests } from "../models/requests.server";
import { processPendingMedia } from "../models/reviews.server";
import { runQueuedImports } from "../models/imports.server";

// In-process background worker. Every minute it:
//  - runs queued review imports
//  - copies imported photos/videos into Shopify Files and resolves CDN urls
//  - sends due review request emails and reminders
// Also exposed as POST /jobs/run for an external cron (see README).

const INTERVAL_MS = 60 * 1000;

declare global {
  // eslint-disable-next-line no-var
  var __brainboxScheduler: NodeJS.Timeout | undefined;
  // eslint-disable-next-line no-var
  var __brainboxRunning: boolean | undefined;
}

export async function runBackgroundJobs() {
  if (globalThis.__brainboxRunning) return { skipped: "already running" };
  globalThis.__brainboxRunning = true;
  const results: Record<string, unknown> = {};
  try {
    results.imports = await runQueuedImports();

    const shops = await db.reviewMedia.findMany({
      where: { url: "" },
      select: { review: { select: { shop: true } } },
      distinct: ["reviewId"],
      take: 200,
    });
    const uniqueShops = [...new Set(shops.map((m) => m.review.shop))];
    for (const shop of uniqueShops) await processPendingMedia(shop);
    results.mediaShops = uniqueShops.length;

    results.emails = await processDueRequests();
  } catch (error) {
    console.error("[jobs] run failed", error);
    results.error = String(error);
  } finally {
    globalThis.__brainboxRunning = false;
  }
  return results;
}

export function startScheduler() {
  if (process.env.DISABLE_SCHEDULER === "true") return;
  if (globalThis.__brainboxScheduler) return;
  globalThis.__brainboxScheduler = setInterval(runBackgroundJobs, INTERVAL_MS);
  globalThis.__brainboxScheduler.unref?.();
  setTimeout(runBackgroundJobs, 15_000).unref?.();
}
