import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

export type Vars = CSSProperties & Record<`--${string}`, string | number>;

/** True after the first client paint, used to start width transitions. */
export function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return mounted;
}

/* ---------------- Logo ---------------- */

const BUBBLE =
  "M18 4H46a14 14 0 0 1 14 14v20a14 14 0 0 1-14 14H27l-10.5 8.2c-.9.7-2.2.1-2.2-1V51.4A14 14 0 0 1 4 38V18A14 14 0 0 1 18 4Z";
const STAR =
  "M32 13.5 L35.7 22.9 L45.79 23.52 L37.99 29.95 L40.52 39.73 L32 34.3 L23.48 39.73 L26.01 29.95 L18.21 23.52 L28.3 22.9Z";

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id="bb-logo-g" x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#3CC47A" />
          <stop offset="1" stopColor="#17895A" />
        </linearGradient>
      </defs>
      <path d={BUBBLE} fill="url(#bb-logo-g)" />
      <path d={STAR} fill="#fff" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="50.5" cy="13.5" r="4.2" fill="#38A6E8" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="bb-logo">
      <LogoMark size={size} />
      <span className="bb-logo__word">
        BrainBox <span>Reviews</span>
      </span>
    </span>
  );
}

/* ---------------- Emblems (stroke icons) ---------------- */

const ICONS: Record<string, ReactNode> = {
  star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z" />,
  sparkle: (
    <>
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
      <path d="M12 8.5l1.2 2.3 2.3 1.2-2.3 1.2L12 15.5l-1.2-2.3L8.5 12l2.3-1.2z" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="M4 7l8 6 8-6" />
    </>
  ),
  trend: (
    <>
      <path d="M4 17l5.5-5.5 3.5 3.5L20 8" />
      <path d="M15 8h5v5" />
    </>
  ),
  external: (
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4l-9 9" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  chat: <path d="M5 5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-4 3v-3H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.6-4.5L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.6 4.5L20 16" />
      <path d="M20 20v-4h-4" />
    </>
  ),
  gift: (
    <>
      <rect x="4" y="9" width="16" height="11" rx="1.5" />
      <path d="M3.5 9h17v3.5h-17zM12 9v11" />
      <path d="M12 9c-2.5 0-4-1-4-2.5S9.5 4 12 9zM12 9c2.5 0 4-1 4-2.5S14.5 4 12 9z" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" />
      <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
      <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7 3v5.5c0 4.3-3 7.7-7 9.5-4-1.8-7-5.2-7-9.5V6z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  layout: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M3.5 9h17M9 9v10.5" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
    </>
  ),
  tag: (
    <>
      <path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z" />
      <circle cx="8" cy="8" r="1.4" />
    </>
  ),
  box: (
    <>
      <path d="M4 7.5L12 4l8 3.5v9L12 20l-8-3.5z" />
      <path d="M4 7.5L12 11l8-3.5M12 11v9" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="M3 10h18M7 15h3" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
};

export type IconName = keyof typeof ICONS;

export function Icon({ name, size }: { name: IconName; size?: number }) {
  return (
    <svg className="bb-icon" viewBox="0 0 24 24" aria-hidden="true" style={size ? { width: size, height: size } : undefined}>
      {ICONS[name]}
    </svg>
  );
}

export function Emblem({ name, tone = "green" }: { name: IconName; tone?: "green" | "blue" }) {
  return (
    <span className={`bb-emblem${tone === "blue" ? " bb-emblem--blue" : ""}`}>
      <Icon name={name} />
    </span>
  );
}

/* ---------------- Stars ---------------- */

const STAR_24 = "M12 2.8l2.85 5.95 6.5.85-4.75 4.5 1.2 6.45L12 17.4l-5.8 3.15 1.2-6.45-4.75-4.5 6.5-.85z";

export function Stars({ rating, size = "sm", color = "#22A565" }: { rating: number; size?: "sm" | "lg" | "xs"; color?: string }) {
  const full = Math.round(rating);
  return (
    <span className={size === "xs" ? "mk-stars" : `bb-stars${size === "lg" ? " bb-stars--lg" : ""}`} aria-label={`${rating} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} viewBox="0 0 24 24" aria-hidden="true">
          <path d={STAR_24} fill={i < full ? color : "#DCE4DF"} />
        </svg>
      ))}
    </span>
  );
}

/* ---------------- Page header ---------------- */

export function PageHero({
  eyebrow,
  title,
  accent,
  sub,
  icon = "star",
  children,
}: {
  eyebrow: string;
  title: string;
  accent?: string;
  sub?: ReactNode;
  icon?: IconName;
  children?: ReactNode;
}) {
  return (
    <div className="bb-header bb-fade" style={{ marginBottom: 16 }}>
      <div className="bb-header__main">
        <Emblem name={icon} />
        <div style={{ minWidth: 0 }}>
          <div className="bb-eyebrow">{eyebrow}</div>
          <h1 className="bb-title">
            {title} {accent && <em>{accent}</em>}
          </h1>
          {sub && <p className="bb-sub">{sub}</p>}
        </div>
      </div>
      {children && <div className="bb-actions">{children}</div>}
    </div>
  );
}

export function Kpi({
  icon,
  label,
  value,
  hint,
  tone = "green",
}: {
  icon: IconName;
  label: string;
  value: string;
  hint?: string;
  tone?: "green" | "blue";
}) {
  return (
    <div className="bb-kpi">
      <Emblem name={icon} tone={tone} />
      <div className="bb-kpi__body">
        <span className="bb-kpi__label">{label}</span>
        <span className="bb-kpi__value">{value}</span>
        {hint && <span className="bb-kpi__hint">{hint}</span>}
      </div>
    </div>
  );
}

export function Avatar({ name }: { name: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span className="bb-avatar" aria-hidden="true">
      {initials || "?"}
    </span>
  );
}

/** Link that leaves the embedded app and opens in a new browser tab. */
export function ExternalLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

/* ---------------- Storefront mockups ---------------- */

function Browser({ children }: { children: ReactNode }) {
  return (
    <div className="mk">
      <div className="mk__bar">
        <i />
        <i />
        <i />
      </div>
      <div className="mk__body">{children}</div>
    </div>
  );
}

const L = ({ w, dark }: { w: string; dark?: boolean }) => <div className={`mk-line${dark ? " mk-line--dark" : ""}`} style={{ width: w }} />;

export function MockSearch() {
  return (
    <Browser>
      <div className="mk-g-url">yourstore.com › products › linen-shirt</div>
      <div className="mk-g-title">Linen Overshirt – Your Store</div>
      <div className="mk-hl" style={{ display: "flex", alignItems: "center", gap: 4, padding: "2px 3px" }}>
        <Stars rating={5} size="xs" color="#F5A623" />
        <span className="mk-txt">Rating: 4.8 · 128 reviews</span>
      </div>
      <L w="95%" />
      <L w="70%" />
    </Browser>
  );
}

export function MockReviews() {
  return (
    <Browser>
      <div style={{ display: "grid", gridTemplateColumns: "38% 1fr", gap: 6 }}>
        <div className="mk-img" style={{ height: 34 }} />
        <div style={{ display: "grid", gap: 4, alignContent: "start" }}>
          <L w="85%" dark />
          <L w="45%" />
          <L w="60%" />
        </div>
      </div>
      <div className="mk-hl" style={{ padding: 4, display: "grid", gap: 3 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span className="mk-txt">
            <b>4.8</b>
          </span>
          <Stars rating={5} size="xs" />
          <span className="mk-txt">128 reviews</span>
        </div>
        <L w="90%" />
        <L w="75%" />
      </div>
    </Browser>
  );
}

export function MockBadge() {
  return (
    <Browser>
      <div style={{ display: "grid", gridTemplateColumns: "42% 1fr", gap: 6 }}>
        <div className="mk-img" style={{ height: 58 }} />
        <div style={{ display: "grid", gap: 4, alignContent: "start" }}>
          <div className="mk-txt">
            <b>Linen Overshirt</b>
          </div>
          <div className="mk-hl" style={{ display: "inline-flex", alignItems: "center", gap: 3, padding: "1px 3px", width: "fit-content" }}>
            <Stars rating={5} size="xs" />
            <span className="mk-txt">(128)</span>
          </div>
          <div className="mk-txt">
            <b>$49.00</b>
          </div>
          <div style={{ height: 9, borderRadius: 3, background: "#22A565", width: "80%" }} />
        </div>
      </div>
    </Browser>
  );
}

export function MockQa() {
  return (
    <Browser>
      <div className="mk-txt">
        <b>Questions &amp; answers</b>
      </div>
      <div className="mk-hl" style={{ padding: 4, display: "grid", gap: 4 }}>
        <div className="mk-card">
          <div className="mk-txt">
            <b>Q:</b> Does it run true to size?
          </div>
          <div className="mk-txt" style={{ color: "#1A8A54" }}>
            <b style={{ color: "#1A8A54" }}>A:</b> Yes, order your usual size.
          </div>
        </div>
        <div className="mk-card">
          <L w="70%" dark />
          <L w="50%" />
        </div>
      </div>
    </Browser>
  );
}

export function MockCarousel() {
  return (
    <Browser>
      <L w="40%" dark />
      <div className="mk-hl" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4, padding: 4 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="mk-card">
            <Stars rating={5} size="xs" />
            <L w="90%" />
            <L w="65%" />
          </div>
        ))}
      </div>
      <L w="100%" />
    </Browser>
  );
}

export function MockAddProduct() {
  return (
    <Browser>
      <div className="mk-txt">
        <b>Add product</b>
      </div>
      <div className="mk-hl" style={{ padding: 4, display: "grid", gap: 4 }}>
        <L w="80%" dark />
        <div className="mk-img" style={{ height: 22 }} />
        <L w="40%" />
      </div>
      <div style={{ height: 9, borderRadius: 3, background: "#22A565", width: "34%", justifySelf: "end" }} />
    </Browser>
  );
}

export function MockImport() {
  return (
    <Browser>
      <div className="mk-txt">
        <b>Import reviews</b>
      </div>
      <div className="mk-hl" style={{ padding: 4, display: "grid", gap: 3 }}>
        {[5, 5, 4].map((r, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 4, alignItems: "center" }}>
            <Stars rating={r} size="xs" />
            <L w={`${90 - i * 15}%`} />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 3 }}>
        {["CSV", "AliExpress", "Amazon"].map((t) => (
          <span key={t} className="mk-txt" style={{ border: "1px solid #E3EAE6", borderRadius: 3, padding: "1px 3px" }}>
            {t}
          </span>
        ))}
      </div>
    </Browser>
  );
}

export function MockReward() {
  return (
    <Browser>
      <div className="mk-txt">
        <b>Thanks for your photo review!</b>
      </div>
      <div className="mk-hl" style={{ padding: 5, display: "grid", gap: 3, justifyItems: "center" }}>
        <span className="mk-txt">Here is 10% off your next order</span>
        <span className="mk-txt" style={{ fontWeight: 700, letterSpacing: 1, color: "#146B42", border: "1px dashed #3CC47A", borderRadius: 3, padding: "1px 6px", background: "#fff" }}>
          THANKS-7KQ2
        </span>
      </div>
      <L w="60%" />
    </Browser>
  );
}
