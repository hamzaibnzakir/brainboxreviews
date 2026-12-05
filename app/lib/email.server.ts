import db from "../db.server";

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

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function fillTemplate(template: string, vars: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    key in vars ? vars[key] : match,
  );
}

/** Shared wrapper so every email looks consistent. */
export function emailLayout(opts: {
  shopName: string;
  content: string;
  footer: string;
  watermark: boolean;
}) {
  return `<!doctype html><html><body style="margin:0;background:#f6f6f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#222">
  <table role="presentation" width="100%" style="padding:24px 12px"><tr><td align="center">
    <table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:12px;padding:28px">
      <tr><td>
        <div style="font-size:13px;color:#888;margin-bottom:8px">${escapeHtml(opts.shopName)}</div>
        ${opts.content}
      </td></tr>
      <tr><td style="padding-top:20px;font-size:12px;color:#999">
        ${opts.footer}
        ${
          opts.watermark
            ? `<br><a href="${process.env.MARKETING_URL || "https://reviews.brainboxecomlab.com"}" style="color:#999">Powered by BrainBox Reviews</a>`
            : ""
        }
      </td></tr>
    </table>
  </td></tr></table></body></html>`;
}
