// The HTML of every email, as pure functions: no database, no environment, so the same code runs in
// the design preview and in the tests. Sending lives in email.server.ts.
//
// Written for mail apps, not browsers: tables, inline styles, no background images, and text that
// still says everything when images are blocked. Dark mode comes from the two class hooks in <style>;
// apps that ignore them (or invert colours themselves) get the light version.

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

export interface EmailBrand {
  /** Our website, linked from the signature. */
  url: string;
  /** Our mark as a square PNG. */
  mark: string;
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = "#1c1c1f";

function luminance(hex: string) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const full = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast between two hex colours; 1 when either can't be read. */
export function contrast(a: string, b: string) {
  const x = luminance(a);
  const y = luminance(b);
  if (x === null || y === null) return 1;
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Near-black or white, whichever reads better on this colour. */
export const readableOn = (hex: string) => (contrast(hex, "#ffffff") >= contrast(hex, "#111111") ? "#ffffff" : "#111111");

/** Colours come from the merchant's settings; anything that isn't a plain hex colour is replaced. */
export const hexColor = (value: string | null | undefined, fallback: string) =>
  /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value ?? "") ? value! : fallback;

/** Asks Shopify's image CDN for exactly the crop that is shown. Other addresses are left alone. */
export function croppedImage(url: string, width: number, height: number) {
  try {
    const u = new URL(url);
    if (u.hostname !== "cdn.shopify.com") return url;
    u.searchParams.set("width", String(width));
    u.searchParams.set("height", String(height));
    u.searchParams.set("crop", "center");
    return u.toString();
  } catch {
    return url;
  }
}

/** Shared wrapper so every email looks consistent. `content` and `footer` are HTML. */
export function emailLayout(opts: {
  shopName: string;
  content: string;
  footer: string;
  watermark: boolean;
  brand: EmailBrand;
  /** First line in the inbox, after the subject. Plain text. */
  preheader?: string;
  /** Small text across from the shop name, e.g. the order. Plain text. */
  aside?: string;
  /** Full-width top of the card, e.g. a product photo. HTML. */
  hero?: string;
}) {
  // Our own signature: outside the merchant's card, last in the email, and only on the Free plan.
  // The mark's cell is Iris with a white star as alt text, so with images blocked it is still a mark.
  const signature = opts.watermark
    ? `
      <tr><td align="center" style="padding:26px 0 4px">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" class="bb-sign" bgcolor="#ffffff" style="background:#ffffff;border-radius:16px;border-collapse:separate"><tr>
          <td style="padding:10px 0 10px 12px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="40" height="40" align="center" valign="middle" bgcolor="#4634B8" style="width:40px;height:40px;background:#4634B8;border-radius:11px;color:#ffffff;font-size:24px;line-height:40px"><a href="${escapeHtml(opts.brand.url)}" style="color:#ffffff;text-decoration:none"><img src="${escapeHtml(opts.brand.mark)}" width="40" height="40" alt="&#9733;" style="display:block;width:40px;height:40px;border:0;border-radius:11px;color:#ffffff;font-size:18px;line-height:40px;text-align:center"></a></td></tr></table></td>
          <td style="padding:10px 18px 10px 12px;font-family:${FONT};font-size:12px;line-height:17px" class="bb-soft"><a href="${escapeHtml(opts.brand.url)}" class="bb-soft" style="color:#5f5f66;text-decoration:none">Powered by<br><strong class="bb-text" style="font-size:16px;line-height:20px;color:${INK}">BrainBox Reviews</strong></a></td>
        </tr></table>
      </td></tr>`
    : "";

  return `<!doctype html>
<html lang="en" xmlns:o="urn:schemas-microsoft-com:office:office"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<title>${escapeHtml(opts.shopName)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (max-width:480px){.bb-pad{padding-left:20px!important;padding-right:20px!important}.bb-h{font-size:26px!important;line-height:31px!important}}
@media (prefers-color-scheme:dark){.bb-page{background:#111113!important}.bb-card,.bb-sign{background:#1f1f23!important}.bb-text{color:#f4f4f6!important}.bb-soft{color:#b9b9c2!important}.bb-line{border-color:#3a3a41!important}.bb-ghost{border-color:#8a8a94!important}.bb-tile{background:#37373f!important}}
</style>
<style>[data-ogsc] .bb-text{color:#f4f4f6!important}[data-ogsc] .bb-soft{color:#b9b9c2!important}</style></head>
<body class="bb-page" style="margin:0;padding:0;background:#efeff1;-webkit-text-size-adjust:100%">
${opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#efeff1">${escapeHtml(opts.preheader)}${"&#847;&zwnj;&nbsp;".repeat(60)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="bb-page" bgcolor="#efeff1" style="background:#efeff1"><tr><td align="center" style="padding:20px 10px 32px">
  <!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:${FONT}">
      <tr><td class="bb-pad" style="padding:6px 32px 16px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td class="bb-text" style="font-size:17px;line-height:24px;font-weight:700;color:${INK}">${escapeHtml(opts.shopName)}</td>
          ${opts.aside ? `<td align="right" class="bb-soft" style="font-size:13px;line-height:24px;color:#5f5f66;white-space:nowrap">${escapeHtml(opts.aside)}</td>` : ""}
        </tr></table>
      </td></tr>
      <tr><td class="bb-card" bgcolor="#ffffff" style="background:#ffffff;border-radius:18px;overflow:hidden">
        ${opts.hero ?? ""}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="bb-pad bb-text" style="padding:30px 32px 32px;font-size:16px;line-height:25px;color:${INK}">
        ${opts.content}
        </td></tr></table>
      </td></tr>
      <tr><td class="bb-pad bb-soft" align="center" style="padding:20px 32px 0;font-size:13px;line-height:20px;color:#5f5f66">
        ${opts.footer}
      </td></tr>${signature}
  </table>
  <!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

/** Outlook ignores padding on links, so the cell is painted and Outlook gets the padding there. */
export function emailButton(url: string, label: string, ghost = false) {
  const color = "#111111";
  const text = ghost ? INK : "#ffffff";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate"><tr><td align="center" class="${ghost ? "bb-ghost" : ""}"${ghost ? "" : ` bgcolor="${color}"`} style="border-radius:12px;${ghost ? "border:1px solid #8f8f98" : `background:${color}`};mso-padding-alt:13px 24px"><a href="${escapeHtml(url)}" class="${ghost ? "bb-text" : ""}" style="display:inline-block;padding:13px 24px;font-size:16px;line-height:20px;font-weight:700;color:${text};text-decoration:none">${escapeHtml(label)}</a></td></tr></table>`;
}

/**
 * Five tiles, one per rating, each a link that opens the review page with that many stars set.
 * All five are the same size and colour: a 1-star answer is as easy to give as a 5-star one.
 */
export function starTiles(url: string, star: string) {
  // Gold on near-black is the clearest way to show stars, and it survives dark mode. A star colour
  // that would get lost on black goes on a pale tile instead.
  const dark = contrast(star, INK) >= 3.4;
  const tile = dark ? INK : "#f1f1f3";
  const digit = dark ? "#ffffff" : INK;
  const cells = [1, 2, 3, 4, 5]
    .map(
      (n) => `<td width="20%" align="center" bgcolor="${tile}"${dark ? ' class="bb-tile"' : ""} style="width:20%;background:${tile};border-radius:12px"><a href="${escapeHtml(url)}&amp;rating=${n}" aria-label="${n} star${n > 1 ? "s" : ""}" style="display:block;padding:12px 0 10px;text-decoration:none;color:${star}"><span style="display:block;font-family:Arial,sans-serif;font-size:36px;line-height:36px;color:${star}">&#9733;</span><span style="display:block;padding-top:4px;font-size:13px;line-height:16px;font-weight:700;color:${digit}">${n}</span></a></td>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="6" border="0" style="border-collapse:separate;border-spacing:6px;margin:0 -6px;width:calc(100% + 12px)"><tr>${cells}</tr></table>`;
}

export interface RequestEmailInput {
  shopName: string;
  orderName: string;
  /** The merchant's own heading and text, with their placeholders already filled in. Plain text. */
  heading: string;
  body: string;
  star: string;
  /** url: the signed review link. `&rating=n` is added for each star. */
  products: Array<{ title: string; image?: string | null; url: string }>;
  unsubscribe: string;
  isReminder: boolean;
  watermark: boolean;
  brand: EmailBrand;
}

/** "How was it?": the review request and its one reminder. */
export function requestEmail(o: RequestEmailInput) {
  const star = hexColor(o.star, "#FFB400");
  const single = o.products.length === 1 ? o.products[0] : null;
  const photo = (src: string, url: string, alt: string, w: number, h: number, style: string) =>
    `<a href="${escapeHtml(url)}" style="text-decoration:none"><img src="${escapeHtml(croppedImage(src, w * 2, h * 2))}" width="${w}" alt="${escapeHtml(alt)}" style="display:block;border:0;height:auto;font-size:15px;line-height:22px;font-weight:700;color:#5f5f66;${style}"></a>`;

  const items = o.products
    .map((p, i) => {
      const title = `<div class="bb-text" style="font-size:18px;line-height:25px;font-weight:700;color:${INK}">${escapeHtml(p.title)}</div>`;
      const head =
        !single && p.image
          ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="80" valign="middle" style="padding-right:16px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="80" height="80" bgcolor="#e4e4e8" style="width:80px;height:80px;background:#e4e4e8;border-radius:12px">${photo(p.image, p.url, "", 80, 80, "width:80px;border-radius:12px")}</td></tr></table></td><td valign="middle">${title}</td></tr></table>`
          : title;
      return `<tr><td class="bb-line" style="padding:${i ? "24px 0 0" : "0"};${i ? "border-top:1px solid #e3e3e6;" : ""}">
          ${head}
          <div style="height:10px;line-height:10px;font-size:10px">&nbsp;</div>
          ${starTiles(p.url, star)}
          <div style="height:12px;line-height:12px;font-size:12px">&nbsp;</div>
          ${single ? emailButton(p.url, "Write a review", true) : `<a href="${escapeHtml(p.url)}" class="bb-text" style="display:inline-block;padding:4px 0;font-size:15px;line-height:22px;font-weight:700;color:${INK};text-decoration:underline">Write a review</a>`}
        </td></tr>${i < o.products.length - 1 ? `<tr><td style="height:24px;line-height:24px;font-size:24px">&nbsp;</td></tr>` : ""}`;
    })
    .join("");

  return emailLayout({
    shopName: o.shopName,
    watermark: o.watermark,
    brand: o.brand,
    preheader: `Tap a star to rate ${o.products.map((p) => p.title).join(", ")}.`,
    aside: o.orderName ? `${o.isReminder ? "Reminder, order" : "Order"} ${o.orderName}` : o.isReminder ? "Reminder" : "",
    hero: single?.image ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#e4e4e8" align="center" style="background:#e4e4e8;border-radius:18px 18px 0 0">${photo(single.image, single.url, single.title, 560, 340, "width:100%;max-width:560px;border-radius:18px 18px 0 0")}</td></tr></table>` : "",
    content: `<h1 class="bb-text bb-h" style="margin:0 0 10px;font-size:30px;line-height:36px;font-weight:800;letter-spacing:-0.6px;color:${INK}">${escapeHtml(o.heading)}</h1>
        <p class="bb-text" style="margin:0 0 24px;font-size:16px;line-height:25px;color:${INK}">${escapeHtml(o.body).replace(/\n/g, "<br>")}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items}</table>`,
    footer: `${o.isReminder ? "This is the only reminder for this order. " : ""}You're receiving this because you ordered ${escapeHtml(o.orderName || "from us")} at ${escapeHtml(o.shopName)}. <a href="${escapeHtml(o.unsubscribe)}" class="bb-soft" style="color:#5f5f66;text-decoration:underline">Unsubscribe from review emails</a>`,
  });
}
