import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { getSettings } from "../models/shop.server";
import { escapeHtml } from "../lib/email.server";
import { optOut, readUnsubscribeToken } from "../lib/unsubscribe.server";

// /unsubscribe?token=...  Linked from every review request email.
// GET shows a confirm button (so link scanners in mail filters can't unsubscribe anyone);
// POST unsubscribes, including one-click unsubscribe from the mail app (RFC 8058).

function page(title: string, body: string, status = 200) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title>
<style>body{margin:0;background:#f4f4f6;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#1f1f24;display:grid;place-items:center;min-height:100vh;padding:16px;box-sizing:border-box}
.card{background:#fff;border-radius:14px;padding:28px;max-width:420px;width:100%;box-shadow:0 1px 2px rgba(0,0,0,.06),0 12px 32px -16px rgba(0,0,0,.18)}
h1{font-size:20px;margin:0 0 8px}p{margin:0 0 18px;line-height:1.55;color:#55555f}
button{font:inherit;font-weight:600;border:0;border-radius:10px;padding:11px 18px;background:#1f1f24;color:#fff;cursor:pointer;width:100%}</style></head>
<body><main class="card"><h1>${escapeHtml(title)}</h1>${body}</main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } });
}

async function shopName(shop: string) {
  try {
    return (await getSettings(shop)).shopName || shop.replace(".myshopify.com", "");
  } catch {
    return shop.replace(".myshopify.com", "");
  }
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const token = new URL(request.url).searchParams.get("token");
  const data = readUnsubscribeToken(token);
  if (!data) return page("Link not valid", "<p>This unsubscribe link is broken or incomplete. Reply to the email and the store will remove you.</p>", 400);
  const name = escapeHtml(await shopName(data.shop));
  return page(
    "Stop review emails?",
    `<p>You won't get any more review request emails from <b>${name}</b>. Order and shipping emails from the store are not affected.</p>
     <form method="post"><input type="hidden" name="token" value="${escapeHtml(token!)}"><button type="submit">Unsubscribe</button></form>`,
  );
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const url = new URL(request.url);
  let token = url.searchParams.get("token");
  if (!token) {
    const form = await request.formData().catch(() => null);
    token = form ? String(form.get("token") ?? "") : null;
  }
  const data = readUnsubscribeToken(token);
  if (!data) return page("Link not valid", "<p>This unsubscribe link is broken or incomplete.</p>", 400);
  await optOut(data.shop, data.hash);
  const name = escapeHtml(await shopName(data.shop));
  return page("You're unsubscribed", `<p>${name} won't send you review request emails any more.</p>`);
};
