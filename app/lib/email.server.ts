import db from "../db.server";
import { emailLayout as layout, escapeHtml, fillTemplate, type EmailBrand } from "./email-html";

// Transactional email through Brevo (https://www.brevo.com).
// Env:
//   BREVO_API_KEY       API key from Brevo > SMTP & API > API keys
//   EMAIL_FROM_ADDRESS  a sender on a domain verified in Brevo, e.g. reviews@brainboxecomlab.com
//   EMAIL_FROM_NAME     default sender name, e.g. "BrainBox Reviews"
//   EMAIL_DAILY_LIMIT   app-wide sends per UTC day (Brevo free plan: 300)
// Without BREVO_API_KEY, emails are logged instead of sent (development).

export interface OutgoingEmail {
  to: string;
  toName?: string | null;
  subject: string;
  html: string;
  text: string;
  fromName?: string | null;
  replyTo?: string | null;
  /** Extra headers, e.g. List-Unsubscribe. */
  headers?: Record<string, string>;
}

export function emailConfigured() {
  return Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM_ADDRESS);
}

export function dailyLimit() {
  return Number(process.env.EMAIL_DAILY_LIMIT) || 300;
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Atomically takes one send from today's app-wide budget.
 * Returns false when the budget is used up; callers retry tomorrow.
 */
export async function reserveDailySend() {
  const day = today();
  await db.emailDay.upsert({ where: { day }, create: { day }, update: {} });
  const taken = await db.emailDay.updateMany({
    where: { day, count: { lt: dailyLimit() } },
    data: { count: { increment: 1 } },
  });
  return taken.count === 1;
}

/** Give a send back to the budget if delivery failed before reaching Brevo. */
export async function releaseDailySend() {
  await db.emailDay.updateMany({
    where: { day: today(), count: { gt: 0 } },
    data: { count: { decrement: 1 } },
  });
}

export async function sentToday() {
  const row = await db.emailDay.findUnique({ where: { day: today() } });
  return row?.count ?? 0;
}

export async function sendEmail(email: OutgoingEmail) {
  const address = process.env.EMAIL_FROM_ADDRESS;
  if (!process.env.BREVO_API_KEY || !address) {
    console.log(`[email:dry-run] to=${email.to} subject="${email.subject}"`);
    return { messageId: "dry-run" };
  }

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: {
        email: address,
        name: (email.fromName || process.env.EMAIL_FROM_NAME || "BrainBox Reviews")
          .replace(/[<>"]/g, "")
          .slice(0, 70),
      },
      to: [{ email: email.to, ...(email.toName ? { name: email.toName } : {}) }],
      subject: email.subject,
      htmlContent: email.html,
      textContent: email.text,
      ...(email.replyTo ? { replyTo: { email: email.replyTo } } : {}),
      ...(email.headers ? { headers: email.headers } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  return (await res.json()) as { messageId: string };
}

export { escapeHtml, fillTemplate };

/** What our own signature at the foot of Free plan emails links to and shows. */
export function emailBrand(): EmailBrand {
  const app = (process.env.SHOPIFY_APP_URL || "https://app.reviews.brainboxecomlab.com").replace(/\/$/, "");
  return {
    url: process.env.MARKETING_URL || "https://reviews.brainboxecomlab.com",
    mark: `${app}/email-mark.png`, // public/email-mark.png
  };
}

/** Shared wrapper so every email looks consistent. */
export function emailLayout(opts: { shopName: string; content: string; footer: string; watermark: boolean }) {
  return layout({ ...opts, brand: emailBrand() });
}
