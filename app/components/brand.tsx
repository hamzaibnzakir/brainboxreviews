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
          <stop offset="0" stopColor="#8E80FF" />
          <stop offset="1" stopColor="#4634B8" />
        </linearGradient>
      </defs>
      <path d={BUBBLE} fill="url(#bb-logo-g)" />
      <path d={STAR} fill="#fff" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="50.5" cy="13.5" r="4.2" fill="#F5A524" stroke="#fff" strokeWidth="2" />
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
  alert: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v5M12 16h.01" />
    </>
  ),
  question: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7M12 16.6h.01" />
    </>
  ),
  chevron: <path d="M9.5 6l6 6-6 6" />,
  x: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  plus: <path d="M12 5v14M5 12h14" />,
  bolt: <path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" />,
  link: (
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </>
  ),
  file: (
    <>
      <path d="M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20z" />
      <path d="M14 3.5V8h4M9 13h6M9 16.5h6" />
    </>
  ),
  puzzle: <path d="M9 4.5a2 2 0 0 1 4 0V6h4v4h-1.5a2 2 0 0 0 0 4H17v4.5H13V17a2 2 0 0 0-4 0v1.5H5V14h1.5a2 2 0 0 0 0-4H5V6h4z" />,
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

/* ---------------- Stars ---------------- */

const STAR_24 = "M12 2.8l2.85 5.95 6.5.85-4.75 4.5 1.2 6.45L12 17.4l-5.8 3.15 1.2-6.45-4.75-4.5 6.5-.85z";

export function Stars({ rating, size = "sm", color = "#F5A524" }: { rating: number; size?: "sm" | "lg"; color?: string }) {
  const full = Math.round(rating);
  return (
    <span className={`bb-stars${size === "lg" ? " bb-stars--lg" : ""}`} role="img" aria-label={`${rating} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} viewBox="0 0 24 24" aria-hidden="true">
          <path d={STAR_24} fill={i < full ? color : "#E3E3E3"} />
        </svg>
      ))}
    </span>
  );
}

/** How brightly a rating burns in the star, from five stars to one. */
export const RATING_LIGHT = ["", "#a0508f", "#d8506c", "#f2714a", "#ff9a3d", "#ffc24d"];

/* ---------------- Building blocks ---------------- */

/** A card that matches Polaris sections, with an optional header row and action. */
export function Card({
  title,
  sub,
  action,
  flush,
  className = "",
  children,
  id,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  flush?: boolean;
  className?: string;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className={`bb-card${flush ? " bb-card--flush" : ""} ${className}`.trim()}>
      {(title || action) && (
        <div className="bb-card__head">
          <div style={{ minWidth: 0 }}>
            {title && <h2 className="bb-card__title">{title}</h2>}
            {sub && <p className="bb-card__sub">{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Tile({ name, tone, size }: { name: IconName; tone?: "warn" | "info" | "ok" | "grey"; size?: "lg" }) {
  return (
    <span className={`bb-tile${tone ? ` bb-tile--${tone}` : ""}${size ? " bb-tile--lg" : ""}`}>
      <Icon name={name} />
    </span>
  );
}

export function Empty({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="bb-empty">
      <Tile name={icon} size="lg" />
      <b>{title}</b>
      {children}
    </div>
  );
}

/** Settings-style row: what it is on the left, the controls on the right. */
export function Annotated({ title, sub, badge, id, children }: { title: string; sub: ReactNode; badge?: ReactNode; id?: string; children: ReactNode }) {
  return (
    <div className="bb-annotated" id={id}>
      <div className="bb-annotated__intro">
        <h2>
          {title} {badge}
        </h2>
        <p>{sub}</p>
      </div>
      <div className="bb-annotated__body">{children}</div>
    </div>
  );
}

export function StarIcon({ color = "#F5A524" }: { color?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={STAR_24} fill={color} />
    </svg>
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
