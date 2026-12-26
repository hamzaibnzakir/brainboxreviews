import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import db from "../db.server";
import { sendWithRetries } from "./email.server";
import { signToken, verifyToken } from "./token.server";
import { network, readAgent } from "./visitor";

// Sign-in for the owner's private dashboard at /admin: one password, no accounts.
// The password is only known as a scrypt hash in ADMIN_PASSWORD_HASH (make one with
// scripts/admin-password.mjs). Guessing is stopped in three ways, all kept in the database so a
// restart changes nothing: per address, per browser that signed in before, and for everyone together.
// Browsers that signed in before are not held up by the last one, so an attack can't lock the owner out.

const HOUR = 3600_000;
const SESSION_DAYS = 14;
const RULES = { quick: { tries: 5, ms: 15 * 60_000 }, day: { tries: 15, ms: 24 * HOUR }, everyone: { tries: 40, ms: HOUR } };
const SESSION = "__Host-bb-admin";
const BROWSER = "__Host-bb-browser";

const sha = (v: string) => createHash("sha256").update(v).digest("hex");
const cookie = (name: string, value: string, seconds: number) => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict`;
function read(request: Request, name: string) {
  const all = (request.headers.get("cookie") ?? "").split(/;\s*/).filter((c) => c.startsWith(`${name}=`));
  return all.length === 1 ? all[0].slice(name.length + 1) : "";
}

/** Our own reverse proxy adds the address it really talked to at the end. Anything before it can be made up. */
export function realAddress(request: Request) {
  return network(request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "unknown");
}
const deviceName = (request: Request) => {
  const a = readAgent(request.headers.get("user-agent") ?? "");
  return `${a.browser} on ${a.os}`;
};

export const adminReady = () => /^scrypt:\d+:\d+:\d+:[\w-]+:[\w-]+$/.test(process.env.ADMIN_PASSWORD_HASH ?? "");

export async function passwordMatches(given: string, stored = process.env.ADMIN_PASSWORD_HASH ?? "") {
  const [, N, r, p, salt, hash] = stored.split(":");
  if (!hash) return false;
  const want = Buffer.from(hash, "base64url");
  const got = await new Promise<Buffer>((ok, no) =>
    scrypt(given.normalize("NFKC"), Buffer.from(salt, "base64url"), want.length, { N: +N, r: +r, p: +p, maxmem: 256 * +N * +r }, (e, key) => (e ? no(e) : ok(key))),
  );
  return timingSafeEqual(got, want);
}

export async function signedIn(request: Request) {
  const token = read(request, SESSION);
  if (!/^[\w-]{43}$/.test(token) || !adminReady()) return null;
  const session = await db.adminSession.findUnique({ where: { id: sessionId(token) } });
  if (!session || session.expiresAt < new Date()) return null;
  if (Date.now() - session.lastAt.getTime() > HOUR) await db.adminSession.updateMany({ where: { id: session.id }, data: { lastAt: new Date() } });
  return session;
}
/** The hash is part of the id, so a new password signs every browser out. */
const sessionId = (token: string) => sha(`${token}|${process.env.ADMIN_PASSWORD_HASH}`);

/** Forms on other websites can't act for the owner. */
export function sameSite(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return Boolean(origin && host && new URL(origin).host === host);
  } catch {
    return false;
  }
}

async function waitFor(from: string, known: string) {
  const now = Date.now();
  const wrongSince = async (who: { from: string } | { known: string }, ms: number) => {
    const good = await db.adminAttempt.findFirst({ where: { ...who, ok: true }, orderBy: { at: "desc" }, select: { at: true } });
    const since = new Date(Math.max(now - ms, good?.at.getTime() ?? 0));
    return db.adminAttempt.findMany({ where: { ...who, ok: false, at: { gt: since } }, orderBy: { at: "desc" }, select: { at: true }, take: 50 });
  };
  const wait = (tries: Array<{ at: Date }>, rule: { tries: number; ms: number }) => (tries.length >= rule.tries ? tries[rule.tries - 1].at.getTime() + rule.ms - now : 0);
  const waits = [];
  for (const rule of [RULES.quick, RULES.day]) waits.push(wait(await wrongSince(known ? { known } : { from }, rule.ms), rule));
  if (!known) {
    const all = await db.adminAttempt.findMany({ where: { known: "", ok: false, at: { gt: new Date(now - RULES.everyone.ms) } }, orderBy: { at: "desc" }, select: { at: true }, take: RULES.everyone.tries });
    waits.push(wait(all, RULES.everyone));
  }
  return Math.max(0, ...waits);
}

export type SignIn = { ok: true; headers: Headers } | { ok: false; status: number; message: string };
/** Tries are handled one at a time, or a hundred at once would all be counted as the first. */
let line: Promise<unknown> = Promise.resolve();
let waiting = 0;

export async function signIn(request: Request, password: string): Promise<SignIn> {
  if (waiting >= 8) return { ok: false, status: 429, message: "Too many tries right now. Wait a minute." };
  waiting++;
  const run = line.then(() => attempt(request, password));
  line = run.catch(() => {});
  try {
    return await run;
  } finally {
    waiting--;
  }
}

async function attempt(request: Request, password: string): Promise<SignIn> {
  const from = realAddress(request);
  const known = verifyToken<{ admin?: string }>(read(request, BROWSER))?.admin ?? "";
  const device = deviceName(request);
  const wait = await waitFor(from, known);
  if (wait > 0) {
    const minutes = Math.ceil(wait / 60_000);
    return { ok: false, status: 429, message: `Too many wrong tries. Try again in ${minutes > 90 ? `${Math.ceil(minutes / 60)} hours` : `${minutes} ${minutes === 1 ? "minute" : "minutes"}`}.` };
  }
  // Written down as wrong before checking, so a crash in between can't give a free guess.
  const row = await db.adminAttempt.create({ data: { ok: false, from, known, device }, select: { id: true } });
  const ok = password.length > 0 && password.length <= 200 && (await passwordMatches(password));
  if (!ok) return { ok: false, status: 401, message: "That password isn't right." };
  await db.adminAttempt.update({ where: { id: row.id }, data: { ok: true } });

  const token = randomBytes(32).toString("base64url");
  await db.adminSession.create({ data: { id: sessionId(token), expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * HOUR), place: from, device } });
  const headers = new Headers();
  headers.append("Set-Cookie", cookie(SESSION, token, SESSION_DAYS * 86400));
  headers.append("Set-Cookie", cookie(BROWSER, signToken({ admin: known || randomBytes(12).toString("base64url") }), 400 * 86400));
  if (!known) tell(device, from);
  return { ok: true, headers };
}

/** A new browser got in: the owner hears about it. */
function tell(device: string, from: string) {
  const to = process.env.ADMIN_ALERT_EMAIL;
  if (!to) return;
  const text = `Somebody signed in to your BrainBox dashboard with a browser we haven't seen before.\n\n${device}, address ${from}\n\nWas it you? Then there's nothing to do. If not, open the dashboard, press "Sign out everywhere" and change the password.`;
  void sendWithRetries({ to, subject: "New sign-in to your BrainBox dashboard", text, html: `<p>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n\n/g, "</p><p>")}</p>` }).catch((error) => console.error("[admin] sign-in notice not sent", String(error).slice(0, 200)));
}

export async function signOut(request: Request, everywhere: boolean) {
  const token = read(request, SESSION);
  if (everywhere) await db.adminSession.deleteMany({});
  else if (token) await db.adminSession.deleteMany({ where: { id: sessionId(token) } });
  return new Headers({ "Set-Cookie": cookie(SESSION, "", 0) });
}

/** For the Security part of the dashboard. */
export async function securityReport() {
  const [sessions, wrongDay, tries] = await Promise.all([
    db.adminSession.findMany({ where: { expiresAt: { gt: new Date() } }, orderBy: { lastAt: "desc" }, take: 10 }),
    db.adminAttempt.count({ where: { ok: false, at: { gt: new Date(Date.now() - 24 * HOUR) } } }),
    db.adminAttempt.findMany({ orderBy: { at: "desc" }, take: 8 }),
  ]);
  return {
    wrongDay,
    sessions: sessions.map((s) => ({ device: s.device, place: s.place, lastAt: s.lastAt.toISOString() })),
    tries: tries.map((t) => ({ at: t.at.toISOString(), ok: t.ok, device: t.device, from: t.from })),
  };
}
