import { createHash } from "node:crypto";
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
  /** Same key, same email: Brevo sends it once, however often we ask within 15 minutes. */
  key?: string;
}

/**
 * Why an email didn't go out, which decides what happens next:
 *  - "retry":    a hiccup (timeout, rate limit, server error). Try this email again soon.
 *  - "provider": our account or key has a problem, so no email will work. Stop and try later.
 *  - "refused":  this address or message can't be sent. Trying again won't help.
 */
export class EmailError extends Error {
  constructor(
    readonly kind: "retry" | "provider" | "refused",
    message: string,
    /** We asked, but never heard back: the email may have gone out. */
    readonly unsure = false,
  ) {
    super(message);
    this.name = "EmailError";
  }
}

const TIMEOUT_MS = 15_000;
/** After a provider problem, leave Brevo alone for a while instead of failing every email. */
const PAUSE_MS = 5 * 60_000;
let pausedUntil = 0;
export const emailPaused = () => Date.now() < pausedUntil;

function classify(status: number, body: string): EmailError {
  const detail = `Brevo ${status}: ${body.slice(0, 300)}`;
  let code = "";
  let message = "";
  try {
    ({ code = "", message = "" } = JSON.parse(body) as { code?: string; message?: string });
  } catch {
    // Not JSON: the status has to do.
  }
  // Only what is surely about our account may stop every store's emails. 401 and 403 are also what
  // Brevo answers when it doesn't know the server's IP address.
  if ([401, 402, 403].includes(status) || /^(not_enough_credits|account_under_validation|permission_denied|unauthorized)$/.test(code)) {
    return new EmailError("provider", detail);
  }
  if (status === 400 && /\bin to\b|recipient/i.test(message)) return new EmailError("refused", detail);
  // Anything unclear is tried again a few times, without holding up the others.
  return new EmailError("retry", detail);
}

/** Errors from before the request left us. After any other error, the email may have gone out. */
const NOT_SENT = /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT/;

const senderName = (name: string | null | undefined) =>
  (name ?? "").replace(/[<>"\r\n]/g, "").trim().slice(0, 70);

/** Brevo wants a UUID. The same key text always gives the same one. */
function uuidFrom(key: string) {
  const h = createHash("sha256").update(key).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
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
  await db.emailDay.createMany({ data: [{ day }], skipDuplicates: true });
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

  const headers = { ...email.headers, ...(email.key ? { idempotencyKey: uuidFrom(email.key) } : {}) };
  let status: number;
  let body: string;
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      // Without a limit, one reply that never comes would hold up every later email.
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "api-key": process.env.BREVO_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: {
          email: address,
          name: senderName(email.fromName) || senderName(process.env.EMAIL_FROM_NAME) || "BrainBox Reviews",
        },
        to: [{ email: email.to, ...(email.toName ? { name: email.toName.slice(0, 70) } : {}) }],
        subject: email.subject,
        htmlContent: email.html,
        textContent: email.text,
        ...(email.replyTo ? { replyTo: { email: email.replyTo } } : {}),
        ...(Object.keys(headers).length ? { headers } : {}),
      }),
    });
    status = res.status;
    body = await res.text();
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause?.code ?? "";
    throw new EmailError("retry", `Brevo could not be reached: ${String(error)} ${cause}`, !NOT_SENT.test(cause));
  }
  // It already has this exact email from an earlier try whose answer we never got.
  // Seen live: 400 duplicate_parameter "Email for the idempotency key has already been processed".
  if (status === 400 && /idempotency key|duplicate_request/i.test(body)) return { messageId: "duplicate" };
  if (status < 200 || status > 299) {
    const error = classify(status, body);
    if (error.kind === "provider") {
      pausedUntil = Date.now() + PAUSE_MS;
      console.error(`[email] PAUSED for 5 minutes, no email will be sent: ${error.message}`);
    }
    throw error;
  }
  pausedUntil = 0;
  let messageId = "";
  try {
    messageId = (JSON.parse(body) as { messageId?: string }).messageId ?? "";
  } catch {
    // Accepted is accepted, whatever the reply looks like.
  }
  return { messageId };
}

/** For emails that aren't in the review request queue: a few tries over about a minute. */
export async function sendWithRetries(email: OutgoingEmail, waits = [3_000, 15_000, 40_000]) {
  for (let i = 0; ; i++) {
    try {
      return await sendEmail(email);
    } catch (error) {
      if (!(error instanceof EmailError) || error.kind !== "retry" || i >= waits.length) throw error;
      await new Promise((r) => setTimeout(r, waits[i]));
    }
  }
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
