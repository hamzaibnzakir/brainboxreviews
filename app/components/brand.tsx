import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/** Animated number that counts up from 0 once mounted. */
export function useCountUp(target: number, duration = 1200) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = reduced ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(target * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

/** True after the first client paint, used to trigger CSS width/angle transitions. */
export function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return mounted;
}

const SPARKS = [
  { left: "8%", top: "70%", delay: "0s", size: 12 },
  { left: "22%", top: "85%", delay: "1.6s", size: 16 },
  { left: "41%", top: "78%", delay: "3.1s", size: 10 },
  { left: "58%", top: "90%", delay: "0.8s", size: 14 },
  { left: "74%", top: "80%", delay: "2.4s", size: 11 },
  { left: "90%", top: "88%", delay: "4.2s", size: 15 },
];

export function Aurora() {
  return (
    <>
      <div className="bb-hero__aurora" aria-hidden="true" />
      {SPARKS.map((s, i) => (
        <span
          key={i}
          className="bb-spark"
          aria-hidden="true"
          style={{ left: s.left, top: s.top, animationDelay: s.delay, fontSize: s.size }}
        >
          ★
        </span>
      ))}
    </>
  );
}

/** Compact animated header used at the top of every admin page. */
export function PageHero({
  eyebrow,
  title,
  accent,
  sub,
  children,
}: {
  eyebrow: string;
  title: string;
  accent?: string;
  sub?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="bb-hero bb-hero--compact" style={{ marginBottom: 16 }}>
      <Aurora />
      <div className="bb-hero__row">
        <div>
          <span className="bb-hero__eyebrow">
            <span className="bb-dot" />
            {eyebrow}
          </span>
          <h1 className="bb-hero__title">
            {title} {accent && <span className="bb-grad-text">{accent}</span>}
          </h1>
          {sub && <p className="bb-hero__sub">{sub}</p>}
        </div>
        {children && <div className="bb-hero__actions">{children}</div>}
      </div>
    </div>
  );
}

export function StatCard({
  icon,
  label,
  value,
  decimals = 0,
  suffix = "",
  hint,
  colors = ["#ffb400", "#ff7a1a"],
  index = 0,
}: {
  icon: string;
  label: string;
  value: number;
  decimals?: number;
  suffix?: string;
  hint?: string;
  colors?: [string, string];
  index?: number;
}) {
  const n = useCountUp(value);
  const style: Vars = { "--i": index, "--c1": colors[0], "--c2": colors[1] };
  return (
    <div className="bb-stat" style={style}>
      <div className="bb-stat__icon" aria-hidden="true">
        {icon}
      </div>
      <div className="bb-stat__label">{label}</div>
      <div className="bb-stat__value">
        {n.toFixed(decimals)}
        {suffix}
      </div>
      {hint && <div className="bb-stat__hint">{hint}</div>}
    </div>
  );
}

export function StarText({ rating }: { rating: number }) {
  const r = Math.round(rating);
  return (
    <span className="bb-stars" aria-label={`${rating} out of 5 stars`}>
      {"★".repeat(r)}
      <span>{"★".repeat(5 - r)}</span>
    </span>
  );
}

const AVATAR_COLORS: [string, string][] = [
  ["#7c5cff", "#ff4f8b"],
  ["#19c39c", "#2f80ff"],
  ["#ffb400", "#ff7a1a"],
  ["#ff4f8b", "#ff7a1a"],
  ["#2f80ff", "#7c5cff"],
];

export function Avatar({ name }: { name: string }) {
  const initial = (name.trim()[0] || "?").toUpperCase();
  const [a1, a2] = AVATAR_COLORS[initial.charCodeAt(0) % AVATAR_COLORS.length];
  const style: Vars = { "--a1": a1, "--a2": a2 };
  return (
    <div className="bb-avatar" style={style} aria-hidden="true">
      {initial}
    </div>
  );
}

/** Link that opens outside the embedded app frame, in a new browser tab. */
export function ExternalLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}
