// Lightweight spam and profanity checks. Reviews that fail are held for
// approval rather than rejected, so merchants never lose genuine feedback.

const BLOCKED_WORDS = [
  "fuck",
  "shit",
  "bitch",
  "cunt",
  "asshole",
  "bastard",
  "dick",
  "nigger",
  "faggot",
  "retard",
  "whore",
  "slut",
];

const BLOCKED_RE = new RegExp(`\\b(${BLOCKED_WORDS.join("|")})\\w*`, "i");
const LINK_RE = /(https?:\/\/|www\.)\S+/i;

export function containsProfanity(text: string) {
  return BLOCKED_RE.test(text);
}

export function looksLikeSpam(text: string) {
  const links = text.match(new RegExp(LINK_RE, "gi")) ?? [];
  if (links.length >= 2) return true;
  // Long runs of the same character, e.g. "!!!!!!!!!!!!!!!!"
  if (/(.)\1{14,}/.test(text)) return true;
  return false;
}

export function clean(text: unknown, max: number) {
  return String(text ?? "")
    // eslint-disable-next-line no-control-regex -- strips control characters on purpose
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim()
    .slice(0, max)
    // Half an emoji (cut at the limit, or sent like that) can't be stored: Postgres refuses the text.
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}

export function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
