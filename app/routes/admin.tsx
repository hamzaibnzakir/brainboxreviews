import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { ActionFunctionArgs, HeadersFunction, LinksFunction, LoaderFunctionArgs, MetaFunction } from "react-router";
import { data, Form, isRouteErrorResponse, Link, redirect, useActionData, useLoaderData, useNavigation, useRevalidator, useRouteError } from "react-router";
import css from "../styles/dashboard.css?url";
import { adminReady, sameSite, securityReport, signedIn, signIn, signOut } from "../lib/admin-auth.server";
import { flag } from "../lib/visitor";
import { landPath, MAP, onMap } from "../lib/world";
import { dashboard, RANGES, SHOW, type Dashboard, type Range, type Show } from "../models/dashboard.server";

// The owner's private numbers: who visits our website, what they do there, and which stores try the app.

export const links: LinksFunction = () => [{ rel: "stylesheet", href: css }];
export const meta: MetaFunction = () => [{ title: "BrainBox numbers" }, { name: "robots", content: "noindex, nofollow" }];

const GUARD = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://cdn.shopify.com; font-src 'self' https://cdn.shopify.com; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
export const headers: HeadersFunction = ({ loaderHeaders, actionHeaders }) => {
  const h = new Headers(GUARD);
  for (const from of [loaderHeaders, actionHeaders]) for (const c of from?.getSetCookie?.() ?? []) h.append("Set-Cookie", c);
  return h;
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  if (!(await signedIn(request))) return data({ ready: adminReady(), d: null, security: null, lists: null }, { headers: GUARD });
  const q = new URL(request.url).searchParams;
  const range = (q.get("range") ?? "7") as Range;
  const show = (q.get("show") ?? "all") as Show;
  const [d, security] = await Promise.all([
    dashboard(range in RANGES ? range : "7", show in SHOW ? show : "all", Math.min(5000, Math.max(1, Math.round(Number(q.get("page"))) || 1))),
    securityReport(),
  ]);
  return data({ ready: true, d, security, lists: { ranges: (["today", "7", "30", "all"] as const).map((key) => [key, RANGES[key]]), show: Object.entries(SHOW) } }, { headers: GUARD });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  if (!sameSite(request)) return data({ message: "That request came from somewhere else. Open this page again." }, { status: 403, headers: GUARD });
  const form = await request.formData();
  const intent = form.get("intent");
  if (intent === "out" || intent === "out-all") {
    if (intent === "out-all" && !(await signedIn(request))) return redirect("/admin");
    return redirect("/admin", { headers: await signOut(request, intent === "out-all") });
  }
  if (!adminReady()) return data({ message: "No password is set on the server yet." }, { status: 503, headers: GUARD });
  const result = await signIn(request, String(form.get("password") ?? ""));
  if (!result.ok) return data({ message: result.message }, { status: result.status, headers: GUARD });
  return redirect("/admin", { headers: result.headers });
};

// ------------------------------------------------------------------ words and numbers
const ZONE = "Africa/Lagos";
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit" });
const dayName = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, day: "numeric", month: "short" });
const n = (x: number) => x.toLocaleString("en-US");
const some = (x: number, one: string, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;
const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");
const spent = (s: number) => (s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min ${s % 60 ? `${s % 60} s` : ""}`.trim() : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`);
function when(at: number, now: number) {
  const m = Math.round((now - at) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const same = dayName.format(at) === dayName.format(now);
  return same ? clock.format(at) : `${dayName.format(at)}, ${clock.format(at)}`;
}

const Mark = () => (
  <svg className="nm-mark" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M18 4H46a14 14 0 0 1 14 14v20a14 14 0 0 1-14 14H27l-10.5 8.2c-.9.7-2.2.1-2.2-1V51.4A14 14 0 0 1 4 38V18A14 14 0 0 1 18 4Z" fill="#6c5cf6" />
    <path d="M32 13.5 35.7 22.9 45.79 23.52 37.99 29.95 40.52 39.73 32 34.3 23.48 39.73 26.01 29.95 18.21 23.52 28.3 22.9Z" fill="#fff" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

export default function Admin() {
  const { ready, d, security, lists } = useLoaderData<typeof loader>();
  return d && security && lists ? <Numbers d={d} security={security} lists={lists} /> : <SignIn ready={ready} />;
}

function SignIn({ ready }: { ready: boolean }) {
  const said = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  return (
    <main className="nm nm-door">
      <Form method="post" className="nm-login">
        <Mark />
        <h1>BrainBox numbers</h1>
        <input type="text" name="username" autoComplete="username" value="brainbox" readOnly hidden />
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={200} aria-describedby="said" disabled={!ready} />
        <p id="said" role="alert">{ready ? said?.message : "No password is set on the server yet."}</p>
        <button type="submit" disabled={busy || !ready}>{busy ? "Checking…" : "Sign in"}</button>
      </Form>
    </main>
  );
}

function Numbers({ d, security, lists }: { d: Dashboard; security: Awaited<ReturnType<typeof securityReport>>; lists: { ranges: string[][]; show: string[][] } }) {
  const again = useRevalidator();
  const moving = useNavigation().state === "loading";
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden && again.state === "idle") void again.revalidate();
    }, 30_000);
    return () => clearInterval(timer);
  }, [again]);
  const to = (change: Record<string, string>) => `?${new URLSearchParams({ range: d.range, show: d.show, ...change })}`;
  const empty = d.sum.visits === 0;
  return (
    <main className={`nm${moving ? " is-moving" : ""}`}>
      <header className="nm-top">
        <h1><Mark />BrainBox numbers</h1>
        <p className={`nm-live${d.live ? " is-on" : ""}`}><i aria-hidden="true" />{d.live ? `${some(d.live, "person", "people")} on the site now` : "Nobody on the site right now"}</p>
        <nav aria-label="Period">
          {lists.ranges.map(([key, name]) => (
            <Link key={key} to={to({ range: key })} aria-current={d.range === key ? "true" : undefined} preventScrollReset>{name}</Link>
          ))}
        </nav>
      </header>

      <section className="nm-funnel" aria-label="Sales funnel">
        <Funnel title="On the website" note="People, counted once a day" steps={[
          ["Visited", d.sum.visitors, d.before?.visitors],
          ["Got to the demo", d.sum.sawDemo, d.before?.sawDemo],
          ["Tried it", d.sum.tried, d.before?.tried],
          ["Clicked Install", d.sum.install, d.before?.install, true],
        ]} versus={!d.before?.visitors ? undefined : d.range === "today" ? "yesterday by now" : "the period before"} />
        <Funnel title="In the app" note="Stores that joined in this period. They can also find you on the App Store itself." steps={[
          ["Installed", d.app.joined, undefined, true],
          ["Opened a page", d.app.opened],
          ["Have reviews", d.app.reviews],
          ["On Pro", d.app.pro, undefined, true],
        ]} />
      </section>

      <Panel title={d.chart.unit === "hour" ? "Visitors by the hour" : d.chart.unit === "day" ? "Visitors by day" : "Visitors by month"} wide>
        <Chart chart={d.chart} />
      </Panel>

      <div className="nm-grid">
        <Panel title="Where they are" className="nm-where">
          <World dots={d.dots} />
          <div className="nm-two">
            <Bars rows={d.byCountry.map((c) => ({ key: c.name, name: <><span aria-hidden="true">{flag(c.code)}</span> {c.name}</>, value: c.visitors, extra: tip(c) }))} empty="No places yet" />
            <Bars rows={d.cities.map((c) => ({ key: `${c.city}${c.country}`, name: <><span aria-hidden="true">{flag(c.country)}</span> {c.city}</>, value: c.visitors }))} empty="No cities yet" />
          </div>
        </Panel>
        <Panel title="How they found you">
          <Table numbers={3} head={["Source", "People", "Tried", "Install"]} rows={d.bySource.map((s) => [s.name, n(s.visitors), n(s.tried), n(s.install)])} empty="Nobody yet. Put ?utm_source=tiktok behind the link in your bio to see TikTok here." />
        </Panel>
        <Panel title="What they click">
          <Table numbers={2} head={["Button or link", "Where", "Clicks", "People"]} rows={d.clicked.map((c) => [<span key="l" className={c.type === "install" ? "nm-gold" : ""}>{c.label}</span>, c.place, n(c.times), n(c.visitors)])} empty="No clicks yet" />
        </Panel>
        <Panel title="What they try in the demo">
          <Table numbers={2} head={["Tried", "Choice", "Times", "People"]} rows={d.demo.map((c) => [c.label, c.detail, n(c.times), n(c.visitors)])} empty="Nobody has tried the demo yet" />
        </Panel>
        <Panel title="How far they get">
          <Bars rows={d.seen.map((s) => ({ key: s.label, name: s.label, value: s.visitors, extra: `${share(s.visitors, d.sum.visitors)} of visitors` }))} empty="Nothing seen yet" />
          {d.faq.length > 0 && <><h3>Questions they open</h3><Bars rows={d.faq.map((s) => ({ key: s.label, name: s.label, value: s.visitors }))} /></>}
        </Panel>
      </div>
      <Panel title="What they use" wide>
        <div className="nm-two">
          <Bars rows={d.byDevice.map((s) => ({ key: s.name, name: s.name, value: s.visitors, extra: tip(s) }))} empty="No devices yet" />
          <Bars rows={d.byBrowser.map((s) => ({ key: s.name, name: s.name, value: s.visitors, extra: tip(s) }))} empty="No browsers yet" />
        </div>
      </Panel>

      <Panel title="Every visit" wide aside={
        <nav className="nm-pills" aria-label="Which visits">
          {lists.show.map(([key, name]) => (
            <Link key={key} to={to({ show: key })} aria-current={d.show === key ? "true" : undefined} preventScrollReset>{name}</Link>
          ))}
        </nav>
      }>
        {d.visits.rows.length === 0 && <p className="nm-none">{empty ? "No visits in this period yet." : "None of the visits in this period."}</p>}
        <ul className="nm-list">{d.visits.rows.map((v) => <Visit key={v.id} v={v} now={d.now} />)}</ul>
        {d.visits.pages > 1 && (
          <p className="nm-pager">
            {d.visits.page > 1 && <Link to={to({ page: String(d.visits.page - 1) })} preventScrollReset>Newer</Link>}
            <span>Page {d.visits.page} of {n(d.visits.pages)}</span>
            {d.visits.page < d.visits.pages && <Link to={to({ page: String(d.visits.page + 1) })} preventScrollReset>Older</Link>}
          </p>
        )}
      </Panel>

      <Panel title="Stores using the app" wide aside={<p className="nm-side">{some(d.app.active, "active store")}, {n(d.app.activePro)} on Pro, {n(d.app.left)} left</p>}>
        <ul className="nm-list">{d.stores.map((s) => <Store key={s.shop} s={s} now={d.now} />)}</ul>
        {d.stores.length === 0 && <p className="nm-none">No stores yet.</p>}
      </Panel>

      {d.broken.length > 0 && (
        <Panel title="Errors visitors ran into" wide>
          <Table numbers={2} head={["Error", "Page", "Times", "People"]} rows={d.broken.map((c) => [c.label, c.place, n(c.times), n(c.visitors)])} />
        </Panel>
      )}

      <Panel title="Sign-ins to this page" wide aside={<p className="nm-side">{security.wrongDay ? `${some(security.wrongDay, "wrong password")} in the last 24 hours` : "No wrong passwords in the last 24 hours"}</p>}>
        <div className="nm-two">
          <Table head={["Signed in now", "Last used"]} rows={security.sessions.map((s) => [`${s.device}, ${s.place}`, when(Date.parse(s.lastAt), d.now)])} empty="" />
          <Table head={["Latest tries", "Result", "When"]} rows={security.tries.map((t) => [`${t.device}, ${t.from}`, t.ok ? "Signed in" : "Wrong password", when(Date.parse(t.at), d.now)])} empty="" />
        </div>
        <Form method="post" className="nm-out">
          <button name="intent" value="out">Sign out</button>
          <button name="intent" value="out-all">Sign out everywhere</button>
          <a href="https://reviews.brainboxecomlab.com/?count=off" target="_blank" rel="noreferrer">Don&apos;t count visits from this device</a>
        </Form>
      </Panel>
      <p className="nm-foot">Times are in Lagos. The page refreshes by itself.</p>
    </main>
  );
}

const tip = (r: { tried: number; install: number }) => `${n(r.tried)} tried the demo, ${n(r.install)} clicked Install`;

function Panel({ title, aside, wide, className = "", children }: { title: string; aside?: ReactNode; wide?: boolean; className?: string; children: ReactNode }) {
  return (
    <section className={`nm-panel${wide ? " is-wide" : ""} ${className}`.trim()}>
      <header><h2>{title}</h2>{aside}</header>
      {children}
    </section>
  );
}

function Funnel({ title, note, steps, versus }: { title: string; note: string; steps: Array<[name: string, value: number, before?: number, goal?: boolean]>; versus?: string }) {
  const top = Math.max(1, steps[0][1]);
  return (
    <div className="nm-flow">
      <h2>{title}</h2>
      <p>{note}</p>
      <ol>
        {steps.map(([name, value, before, goal], i) => {
          const change = before === undefined ? null : value - before;
          return (
            <li key={name} className={goal ? "is-goal" : ""} style={{ "--w": Math.min(1, value / top) } as CSSProperties}>
              <span className="nm-flow__name">{name}</span>
              <b>{n(value)}</b>
              <i aria-hidden="true" />
              <small>
                {i > 0 && <>{share(value, steps[i - 1][1])} of the step before</>}
                {change !== null && versus && <em title={`${n(before!)} in ${versus}`}>{change === 0 ? `Same as ${versus}` : `${change > 0 ? "▲" : "▼"} ${n(Math.abs(change))} vs ${versus}`}</em>}
              </small>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Chart({ chart }: { chart: Dashboard["chart"] }) {
  const [on, setOn] = useState<number | null>(null);
  const most = Math.max(1, ...chart.bars.map((b) => b.visitors));
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 50000].find((s) => most / s <= 4) ?? Math.ceil(most / 4);
  const top = Math.ceil(most / step) * step;
  const name = (at: number) => (chart.unit === "hour" ? clock.format(at) : chart.unit === "day" ? dayName.format(at) : `From ${dayName.format(at)}`);
  const every = Math.max(1, Math.ceil(chart.bars.length / 8));
  const b = on === null ? null : chart.bars[on];
  return (
    <figure className="nm-chart" onPointerLeave={() => setOn(null)}>
      <div className="nm-chart__plot">
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => <span key={v} className="nm-chart__line" style={{ bottom: `${(v / top) * 100}%` }}><em>{n(v)}</em></span>)}
        <div className="nm-chart__bars">
          {chart.bars.map((x, i) => (
            <button key={x.at} type="button" tabIndex={x.visitors ? 0 : -1} className={on === i ? "is-on" : ""} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onClick={() => setOn(i)}
              aria-label={`${name(x.at)}: ${some(x.visitors, "visitor")}, ${n(x.install)} clicked Install`} style={{ "--h": x.visitors / top, "--g": x.install / top } as CSSProperties}>
              <i /><u />
            </button>
          ))}
        </div>
        {b && on !== null && (
          <p className="nm-tip" style={{ left: `clamp(70px, ${((on + 0.5) / chart.bars.length) * 100}%, calc(100% - 70px))` }}><b>{name(b.at)}</b>{some(b.visitors, "visitor")}<br />{n(b.install)} clicked Install</p>
        )}
      </div>
      <div className="nm-chart__days" aria-hidden="true">{chart.bars.map((x, i) => <span key={x.at} className={(i / every) % 2 ? "is-second" : undefined}>{i % every === 0 ? name(x.at) : ""}</span>)}</div>
      <figcaption><span><i />Visitors</span><span className="is-goal"><i />Clicked Install</span></figcaption>
    </figure>
  );
}

const LAND = landPath();
function World({ dots }: { dots: Dashboard["dots"] }) {
  const most = Math.max(1, ...dots.map((x) => x.visitors));
  return (
    <svg className="nm-world" viewBox={`0 0 ${MAP.cols} ${MAP.rows}`} role="img" aria-label={dots.length ? `Map with visits from ${some(dots.length, "place")}` : "Map, no visits yet"}>
      <path d={LAND} />
      {[...dots].reverse().map((x) => {
        const p = onMap(x.lat, x.lon);
        return (
          <circle key={`${x.lat},${x.lon}`} cx={p.x} cy={Math.min(MAP.rows - 0.5, Math.max(0.5, p.y))} r={0.9 + 2.1 * Math.sqrt(x.visitors / most)}>
            <title>{`${x.city ?? "Around here"}: ${some(x.visitors, "visitor")}`}</title>
          </circle>
        );
      })}
    </svg>
  );
}

function Bars({ rows, empty = "" }: { rows: Array<{ key: string; name: ReactNode; value: number; extra?: string }>; empty?: string }) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="nm-none">{empty}</p>;
  return (
    <ul className="nm-bars">
      {rows.map((r) => (
        <li key={r.key} title={r.extra} style={{ "--w": r.value / top } as CSSProperties}><span>{r.name}</span><b>{n(r.value)}</b><i aria-hidden="true" /></li>
      ))}
    </ul>
  );
}

function Table({ head, rows, empty = "Nothing yet", numbers = 0 }: { head: string[]; rows: ReactNode[][]; empty?: string; numbers?: number }) {
  const kind = (i: number) => (i >= head.length - numbers ? "is-number" : undefined);
  if (!rows.length) return <p className="nm-none">{empty}</p>;
  return (
    <div className="nm-scroll">
      <table>
        <thead><tr>{head.map((h, i) => <th key={h} scope="col" className={kind(i)}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} className={kind(k)}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

const SAID: Record<string, (label: string, place: string, detail: string) => ReactNode> = {
  view: (l) => <>Opened <b>{l}</b></>,
  see: (l) => <>Reached <b>{l}</b></>,
  click: (l, p) => <>Clicked <b>{l}</b>{p && ` in ${p}`}</>,
  install: (_, p) => <>Clicked <b>Install</b>{p && ` in ${p}`}</>,
  demo: (l, _, x) => <>Demo: <b>{l}</b>{x && `, ${x}`}</>,
  csv: (l, _, x) => <>CSV preview: <b>{l}</b>{x && `, ${x}`}</>,
  faq: (l) => <>Read <b>{l}</b></>,
  error: (l) => <>Error on the page: {l}</>,
};

function Visit({ v, now }: { v: Dashboard["visits"]["rows"][number]; now: number }) {
  return (
    <li>
      <details>
        <summary>
          <span className="nm-flag" aria-hidden="true">{flag(v.country)}</span>
          <span className="nm-who"><b>{v.place}</b><small>{v.source}{v.campaign ? ` (${v.campaign})` : ""}, {v.device.toLowerCase()}</small></span>
          <span className="nm-tags">
            {v.live && <em className="is-live">Here now</em>}
            {v.tried && <em>Tried the demo</em>}
            {v.install && <em className="is-goal">Clicked Install</em>}
            {v.joined && <em className="is-goal">A store joined {v.joined.minutes} min later</em>}
          </span>
          <span className="nm-when"><b>{when(v.at, now)}</b><small>{spent(v.seconds)}</small></span>
        </summary>
        <div className="nm-more">
          <p>{v.browser} on {v.os}{v.width ? `, ${n(v.width)} px wide` : ""}{v.language ? `, language ${v.language}` : ""}. Landed on {v.landing} and read {v.scroll}% of the page.</p>
          <ol>{v.events.map((e) => <li key={e.id} className={`is-${e.type}`}><time dateTime={new Date(e.at).toISOString()}>{clock.format(e.at)}</time><span>{(SAID[e.type] ?? SAID.click)(e.label, e.place, e.detail)}</span></li>)}</ol>
          {v.joined && <p>{v.joined.shop} joined {v.joined.minutes} min after the Install click. It may well be this visitor, but we can&apos;t be sure.</p>}
        </div>
      </details>
    </li>
  );
}

const DID: Record<string, (detail: string) => string> = {
  installed: () => "Installed the app",
  returned: () => "Came back and installed again",
  uninstalled: () => "Uninstalled the app",
  page: (x) => `Opened ${x}`,
  look: (x) => `Switched the widgets to ${x}`,
  import: (x) => `Imported ${x}`,
  upgraded: () => "Went Pro",
  downgraded: () => "Went back to Free",
};

function Store({ s, now }: { s: Dashboard["stores"][number]; now: number }) {
  return (
    <li className={s.test ? "is-test" : ""}>
      <details>
        <summary>
          <span className="nm-flag" aria-hidden="true">{s.gone ? "👋" : s.pro ? "⭐" : "🛍️"}</span>
          <span className="nm-who"><b>{s.name}</b><small>{s.shop}</small></span>
          <span className="nm-tags">
            {s.test && <em>Test store, not counted</em>}
            {s.gone ? <em className="is-bad">Left {when(s.gone, now)}</em> : s.pro ? <em className="is-goal">Pro</em> : <em>Free</em>}
            {s.own + s.imported > 0 && <em>{some(s.own + s.imported, "review")}</em>}
            {s.failed > 0 && <em className="is-bad">{some(s.failed, "email")} failed</em>}
          </span>
          <span className="nm-when"><b>Joined {when(s.joined, now)}</b><small>{s.last ? `Last here ${when(s.last, now)}` : "Not opened since we count"}</small></span>
        </summary>
        <div className="nm-more">
          <p>{some(s.own, "review")} from shoppers, {n(s.imported)} imported. {some(s.sent, "review email")} sent, {n(s.waiting)} waiting.</p>
          <ol>{s.log.map((e) => <li key={e.id} className={`is-${e.type}`}><time dateTime={new Date(e.at).toISOString()}>{when(e.at, now)}</time><span>{(DID[e.type] ?? (() => e.type))(e.detail)}</span></li>)}</ol>
        </div>
      </details>
    </li>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  return (
    <main className="nm nm-door">
      <div className="nm-login"><Mark /><h1>This page didn&apos;t load</h1><p>{isRouteErrorResponse(error) ? `The server said ${error.status}.` : "Something went wrong on our side."} Your data is safe. Try again in a moment.</p><a href="/admin">Try again</a></div>
    </main>
  );
}
