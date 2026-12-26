// Turns what a browser says about itself into words for the /admin dashboard. Everything here comes
// from strangers, so it is cut to size and never trusted.

/** One line of plain text, without control characters or half emojis. */
export const plain = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/[\p{Cc}\p{Cf}\p{Cs}\s]+/gu, " ")
    .trim()
    .slice(0, max)
    .replace(/[\uD800-\uDBFF]$/, "");

const first = (text: string, table: Array<[RegExp, string]>, other: string) => table.find(([re]) => re.test(text))?.[1] ?? other;

const IN_APP: Array<[RegExp, string]> = [
  [/musical_ly|BytedanceWebview|TikTok|trill_/i, "TikTok"],
  [/Instagram/i, "Instagram"],
  [/FBAN|FBAV|FB_IAB/i, "Facebook"],
  [/Snapchat/i, "Snapchat"],
  [/Pinterest/i, "Pinterest"],
  [/LinkedInApp/i, "LinkedIn"],
  [/Twitter/i, "X"],
];

export function readAgent(ua: string) {
  const app = first(ua, IN_APP, "");
  return {
    device: /iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua) ? "Tablet" : /Mobi|iPhone|iPod|Android|Opera Mini/i.test(ua) ? "Phone" : "Computer",
    os: first(ua, [[/iPhone|iPad|iPod/i, "iOS"], [/Android/i, "Android"], [/Windows/i, "Windows"], [/CrOS/i, "ChromeOS"], [/Mac OS X|Macintosh/i, "macOS"], [/Linux/i, "Linux"]], "Other"),
    browser: app
      ? `${app} app`
      : first(ua, [[/Edg(e|A|iOS)?\//i, "Edge"], [/OPR\/|Opera|OPiOS/i, "Opera"], [/SamsungBrowser/i, "Samsung Internet"], [/UCBrowser/i, "UC Browser"], [/FxiOS|Firefox/i, "Firefox"], [/CriOS|Chrome|Chromium/i, "Chrome"], [/Safari/i, "Safari"]], "Other"),
    app,
  };
}

const KNOWN: Array<[RegExp, string]> = [
  [/(^|\.)apps\.shopify\.com$/, "Shopify App Store"],
  [/(^|\.)shopify\.(com|dev)$/, "Shopify"],
  [/(^|\.)google\.[a-z.]+$/, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)yahoo\.[a-z.]+$/, "Yahoo"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(facebook\.com|fb\.com|messenger\.com)$/, "Facebook"],
  [/^(t\.co|x\.com|twitter\.com)$/, "X"],
  [/(^|\.)reddit\.com$/, "Reddit"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "WhatsApp"],
  [/(^|\.)(t\.me|telegram\.org)$/, "Telegram"],
  [/(^|\.)discord\.(com|gg)$/, "Discord"],
  [/(^|\.)pinterest\.[a-z.]+$/, "Pinterest"],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "ChatGPT"],
  [/(^|\.)claude\.ai$/, "Claude"],
  [/(^|\.)perplexity\.ai$/, "Perplexity"],
];
const TAGS: Record<string, string> = { tiktok: "TikTok", tt: "TikTok", youtube: "YouTube", yt: "YouTube", instagram: "Instagram", ig: "Instagram", facebook: "Facebook", fb: "Facebook", google: "Google", twitter: "X", x: "X", whatsapp: "WhatsApp", linkedin: "LinkedIn", reddit: "Reddit", discord: "Discord", chatgpt: "ChatGPT", "chatgpt.com": "ChatGPT", email: "Email", newsletter: "Email" };

/** Where a visit came from: the tag in the link, else the page before, else the app it opened in. */
export function readSource(tag: string, referrer: string, app: string, own: RegExp) {
  const t = plain(tag, 40);
  if (t) return TAGS[t.toLowerCase()] ?? t[0].toUpperCase() + t.slice(1);
  let host = "";
  try {
    const url = new URL(referrer);
    if (/^https?:$/.test(url.protocol)) host = url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    // Android apps send "android-app://…", which says no more than the app name we already have.
  }
  if (host && !own.test(host)) return first(host, KNOWN, plain(host, 60));
  return app || "Direct";
}

/** An address that stays the same for one household: IPv6 connections own a whole /64. */
export function network(ip: string) {
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(ip)?.[1];
  if (v4) return v4;
  if (!ip.includes(":")) return plain(ip, 45) || "unknown";
  const [head, tail = ""] = ip.toLowerCase().split("%")[0].split("::");
  const a = head ? head.split(":") : [];
  const b = ip.includes("::") && tail ? tail.split(":") : [];
  const all = [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

const NAMES = new Intl.DisplayNames(["en"], { type: "region" });
export function countryName(code: string | null) {
  try {
    return code && /^[A-Z]{2}$/.test(code) ? (NAMES.of(code) ?? code) : "Unknown";
  } catch {
    return "Unknown";
  }
}
export const flag = (code: string | null) =>
  code && /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "🏳️";
