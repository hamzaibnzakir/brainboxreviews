import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Icon, RATING_LIGHT, StarIcon } from "./brand";

/** The fields the previews on the Settings page read, straight from the form as it stands. */
export interface LiveSettings {
  requestsEnabled: boolean;
  requestDelayDays: number;
  reminderEnabled: boolean;
  reminderDelayDays: number;
  emailSenderName: string;
  emailSubject: string;
  emailHeading: string;
  emailBody: string;
  autoPublish: boolean;
  autoPublishMinRating: number;
  profanityFilter: boolean;
  alertsEnabled: boolean;
  alertEmail: string;
  alertMaxRating: number;
  alertOnQuestion: boolean;
  qaEnabled: boolean;
  qaAutoPublish: boolean;
  starColor: string;
  accentColor: string;
  widgetHeading: string;
  reviewsPerPage: number;
}

/** Texts that keep their saved value when the field is left empty. */
const KEEPS = new Set<string>(["emailSubject", "emailHeading", "emailBody", "widgetHeading"]);

/** Follows a form as it is edited, without taking over its fields. */
export function useLiveSettings(saved: LiveSettings) {
  const form = useRef<HTMLFormElement>(null);
  const [live, setLive] = useState(saved);
  const start = useRef(saved);
  const read = useCallback(() => {
    if (!form.current) return;
    const f = new FormData(form.current);
    setLive((was) => {
      const next = { ...was } as Record<keyof LiveSettings, string | number | boolean>;
      for (const key of Object.keys(was) as Array<keyof LiveSettings>) {
        const v = f.get(key);
        if (typeof was[key] === "boolean") next[key] = v === "on";
        else if (v === null) continue;
        else if (typeof was[key] === "number") next[key] = Number(v) || 0;
        else next[key] = String(v).trim() === "" && KEEPS.has(key) ? start.current[key] : String(v);
      }
      return next as unknown as LiveSettings;
    });
  }, []);
  useEffect(() => {
    const el = form.current;
    if (!el) return;
    // The fields update their own value first, so read a moment later.
    const later = () => setTimeout(read, 0);
    const events = ["input", "change", "reset"];
    events.forEach((e) => el.addEventListener(e, later));
    return () => events.forEach((e) => el.removeEventListener(e, later));
  }, [read]);
  return { form, live };
}

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
const stars = (n: number) => `${n} star${n === 1 ? "" : "s"}`;

/** Order, email, reminder on one line, spaced by the real number of days. */
export function EmailTimeline({ live }: { live: LiveSettings }) {
  const first = Math.max(0, live.requestDelayDays);
  const second = first + Math.max(1, live.reminderDelayDays);
  const end = Math.max(1, live.reminderEnabled ? second : first);
  const at = (d: number) => `${(d / end) * 100}%`;
  if (!live.requestsEnabled) return <p className="bb-says">No emails go out. Reviews still come in from your product pages.</p>;
  return (
    <div className="bb-line" role="img" aria-label={`Email ${days(first)} after the order is fulfilled${live.reminderEnabled ? `, reminder ${days(second)} after` : ", no reminder"}`}>
      <div className="bb-line__track">
        <i style={{ left: 0 }} />
        <i className="is-mail" style={{ left: at(first) }} />
        {live.reminderEnabled && <i className="is-mail" style={{ left: at(second) }} />}
      </div>
      <ol>
        <li>
          <b>Day 0</b> Order fulfilled
        </li>
        <li>
          <b>Day {first}</b> Review email
        </li>
        {live.reminderEnabled && (
          <li>
            <b>Day {second}</b> Reminder, only if there is no review yet
          </li>
        )}
      </ol>
    </div>
  );
}

/** The review email as it will arrive, with example names in place of the variables. */
export function EmailPreview({ live, shop }: { live: LiveSettings; shop: string }) {
  const vars: Record<string, string> = { customer_name: "Alex", shop_name: shop, order_name: "#1001" };
  const fill = (t: string) => t.replace(/\{(\w+)\}/g, (all, key: string) => vars[key] ?? all);
  return (
    <figure className={`bb-mail${live.requestsEnabled ? "" : " is-off"}`} aria-label="Preview of the review email">
      <figcaption>
        <b>{live.emailSenderName || shop}</b>
        <span>{fill(live.emailSubject)}</span>
      </figcaption>
      <div className="bb-mail__page">
        <div className="bb-mail__top">
          <b>{shop}</b>
          <span>Order #1001</span>
        </div>
        <div className="bb-mail__card">
          <h3>{fill(live.emailHeading)}</h3>
          <p>{fill(live.emailBody)}</p>
          <b>The product they bought</b>
          <div className="bb-mail__stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <i key={n}>
                <StarIcon color={live.starColor} />
                {n}
              </i>
            ))}
          </div>
          <u>Write a review</u>
        </div>
      </div>
    </figure>
  );
}

/** What happens to a new review of each rating. Lit cards go live, like the lit cards in the star. */
export function PublishRule({ live }: { live: LiveSettings }) {
  const min = live.autoPublishMinRating;
  const passes = (n: number) => live.autoPublish && n >= min;
  const text = !live.autoPublish
    ? "Every review waits for you."
    : min <= 1
      ? "Every review goes live on its own."
      : `Reviews with ${min === 5 ? "5 stars" : `${min} stars or more`} go live on their own. The rest wait for you.`;
  return (
    <>
      <div className="bb-rule" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={passes(n) ? "is-lit" : ""} style={passes(n) ? { ["--lit" as string]: RATING_LIGHT[n] } : undefined}>
            <b>{n}</b>
            <StarIcon color="currentColor" />
            <small>{passes(n) ? "Live" : "Waits"}</small>
          </span>
        ))}
      </div>
      <p className="bb-says" aria-live="polite">
        {text}
        {live.autoPublish && ` Reviews with spam links${live.profanityFilter ? " or swear words" : ""} always wait.`}
      </p>
    </>
  );
}

export function AlertRule({ live, fallback }: { live: LiveSettings; fallback: string }) {
  if (!live.alertsEnabled) return <p className="bb-says">You get no emails from us about reviews or questions.</p>;
  return (
    <p className="bb-says" aria-live="polite">
      You get an email for {live.alertMaxRating >= 5 ? "every new review" : `new reviews with ${stars(live.alertMaxRating)} or fewer`}
      {live.alertOnQuestion ? ", and for every new question" : ""}. {live.alertEmail || fallback ? `They go to ${live.alertEmail || fallback}.` : ""}
    </p>
  );
}

/** Heading, stars and button in the store's colours. Lines stand in for the reviews. */
export function WidgetPreview({ live }: { live: LiveSettings }) {
  const hex = /^#[0-9a-f]{6}$/i.test(live.accentColor) ? live.accentColor : "#111111";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const ink = r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#111" : "#fff";
  return (
    <div className="bb-mini" aria-hidden="true">
      <b>{live.widgetHeading}</b>
      <div className="bb-mini__row">
        <span className="bb-stars bb-stars--lg">
          {[1, 2, 3, 4, 5].map((n) => (
            <StarIcon key={n} color={live.starColor} />
          ))}
        </span>
        <em style={{ background: hex, color: ink }}>Write a review</em>
      </div>
      <div className="bb-mini__lines">
        {Array.from({ length: Math.min(6, Math.max(3, live.reviewsPerPage)) }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <small>{live.reviewsPerPage} reviews, then a button for more</small>
    </div>
  );
}

export function QuestionRule({ live }: { live: LiveSettings }) {
  return (
    <p className="bb-says" aria-live="polite">
      {!live.qaEnabled
        ? "Shoppers can't ask questions."
        : live.qaAutoPublish
          ? "A new question shows on the product page right away, and your answer joins it."
          : "A new question stays private until you answer it."}
    </p>
  );
}

/** One group of settings: what it is and what it does right now on the left, the controls on the right. */
export function SettingsRow({ title, sub, badge, id, preview, children }: { title: string; sub: ReactNode; badge?: ReactNode; id?: string; preview?: ReactNode; children: ReactNode }) {
  return (
    <section className="bb-set" id={id}>
      <div className="bb-set__about">
        <h2>
          {title} {badge}
        </h2>
        <p>{sub}</p>
        {preview && <div className="bb-set__now">{preview}</div>}
      </div>
      <div className="bb-set__body">{children}</div>
    </section>
  );
}

/** Jumps between the groups on a long page. */
export function SettingsIndex({ items }: { items: Array<[id: string, label: string]> }) {
  return (
    <nav className="bb-index" aria-label="Settings on this page">
      {items.map(([id, label]) => (
        <a key={id} href={`#${id}`} onClick={(e) => {
          e.preventDefault();
          const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
          document.getElementById(id)?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
        }}>
          {label} <Icon name="chevron" size={12} />
        </a>
      ))}
    </nav>
  );
}
