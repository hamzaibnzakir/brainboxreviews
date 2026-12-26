import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useLayout } from "./useLayout";
import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import { LOOK_INFO, type Look } from "../lib/looks";
import type { PreviewFeed, Scene, Tone } from "../lib/widget-preview";
import { WidgetFrame } from "./WidgetFrame";

export type Device = "desktop" | "phone";
const WIDTH: Record<Device, number> = { desktop: 1160, phone: 390 };

interface View {
  look: Look;
  tone: Tone;
  scene: Scene;
  feed: PreviewFeed;
}
interface Sheet extends View {
  id: number;
  /** under: the live look, waiting below. loading: not shown yet. in / out: sliding. top: at rest. */
  state: "under" | "loading" | "in" | "top" | "out";
}
type Move = { type: "show"; view: View } | { type: "ready"; id: number } | { type: "settled"; id: number; live: Look | null } | { type: "live"; look: Look | null };

const same = (a: View, b: View) => a.look === b.look && a.tone === b.tone && a.scene === b.scene && a.feed === b.feed;
let next = 1;

/**
 * Pages are stacked like sheets of paper. A new look loads out of sight, then slides in over the
 * old one. Below it stays the look that is live, so the merchant can pull the sheet back and see it.
 * Sheets are only ever appended or removed: moving an iframe in the DOM reloads it.
 */
function reduce(sheets: Sheet[], move: Move): Sheet[] {
  switch (move.type) {
    case "show": {
      const top = sheets.filter((s) => s.state === "top" || s.state === "in").pop();
      const under = sheets.find((s) => s.state === "under");
      const loading = sheets.filter((s) => s.state !== "loading");
      if (top && same(top, move.view)) return loading;
      if (top && under && same(under, move.view)) return loading.map((s) => (s === top ? { ...s, state: "out" } : s));
      return [...loading, { ...move.view, id: next++, state: "loading" }];
    }
    case "ready": {
      const shown = sheets.some((s) => s.state !== "loading" && s.state !== "under");
      return sheets.map((s) => (s.id === move.id && s.state === "loading" ? { ...s, state: shown ? "in" : "top" } : s));
    }
    case "settled": {
      const done = sheets.find((s) => s.id === move.id);
      if (!done) return sheets;
      if (done.state === "out") return sheets.filter((s) => s !== done).map((s) => (s.state === "under" ? { ...s, state: "top" } : s));
      const under = move.live && move.live !== done.look ? sheets.find((s) => same(s, { ...done, look: move.live! }) && s.id < done.id) : undefined;
      return sheets
        .filter((s) => s.id >= done.id || s === under || s.state === "loading")
        .map((s) => (s === done ? { ...s, state: "top" } : s === under ? { ...s, state: "under" } : s));
    }
    case "live": {
      // Keep one sheet of the live look below the one on show, or none when they are the same.
      const top = sheets.find((s) => s.state === "top");
      if (!top || sheets.some((s) => s.state === "in" || s.state === "out")) return sheets;
      const want = move.look && move.look !== top.look ? { ...top, look: move.look } : null;
      const under = sheets.find((s) => s.state === "under");
      if (want ? under && same(under, want) : !under) return sheets;
      const rest = sheets.filter((s) => s !== under);
      return want ? [...rest, { ...want, id: next++, state: "under" }] : rest;
    }
  }
}

interface LookStageProps extends View {
  strings: Record<string, string>;
  live: Look | null;
  device: Device;
}

export function LookStage({ look, tone, scene, feed, live, device, strings }: LookStageProps) {
  const desk = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [sheets, send] = useReducer(reduce, []);
  const [pull, setPull] = useState({ id: 0, cut: 0 });
  const [held, setHeld] = useState(false);
  const views = useRef(new Map<number, Window>());
  const scroll = useRef(0);

  useLayout(() => {
    const el = desk.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    scroll.current = 0;
  }, [scene, feed]);
  useEffect(() => {
    send({ type: "show", view: { look, tone, scene, feed } });
  }, [look, tone, scene, feed]);
  useEffect(() => {
    send({ type: "live", look: live });
  }, [live, sheets]);
  const top = sheets.find((s) => s.state === "top");
  const moving = sheets.filter((s) => s.state === "in" || s.state === "out").pop();
  // How far the top sheet is pulled back, in percent. Every new sheet starts closed.
  const current = top?.id ?? moving?.id ?? 0;
  const cut = pull.id === current ? pull.cut : 0;
  const setCut = (to: number) => setPull({ id: current, cut: Math.min(100, Math.max(0, to)) });

  const ready = useCallback((id: number, view: Window) => {
    views.current.set(id, view);
    view.scrollTo(0, scroll.current);
    // Two sheets on show scroll together, so the same reviews stay side by side.
    view.addEventListener(
      "scroll",
      () => {
        if (Math.abs(view.scrollY - scroll.current) < 1) return;
        scroll.current = view.scrollY;
        for (const [other, w] of views.current) if (other !== id && !w.closed) w.scrollTo(0, scroll.current);
      },
      { passive: true },
    );
    send({ type: "ready", id });
  }, []);
  useEffect(() => {
    const here = new Set(sheets.map((s) => s.id));
    for (const id of views.current.keys()) if (!here.has(id)) views.current.delete(id);
  }, [sheets]);

  const gap = device === "phone" ? 24 : 0;
  const width = device === "phone" ? Math.min(size.w - 36, WIDTH.phone) : size.w;
  // Shrunk to fit, never blown up: a wide screen shows a wider page.
  const paper = device === "phone" ? WIDTH.phone : Math.max(WIDTH.desktop, width);
  const scale = width / paper;
  const height = size.h - gap;
  const canPull = Boolean(top && sheets.some((s) => s.state === "under"));

  const drag = (e: PointerEvent) => {
    const box = page.current?.getBoundingClientRect();
    if (box) setCut(((e.clientX - box.left) / box.width) * 100);
  };
  const nudge = (e: KeyboardEvent) => {
    const to = { ArrowRight: cut + 10, ArrowUp: cut + 10, ArrowLeft: cut - 10, ArrowDown: cut - 10, Home: 0, End: 100 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setCut(to);
  };

  return (
    <div className={`bb-wdesk bb-wdesk--${device}`} ref={desk} data-tone={tone}>
      <div className={`bb-desk__page${held ? " is-held" : ""}`} ref={page} style={{ width, height, "--cut": `${cut}%` } as CSSProperties}>
        {size.w > 0 &&
          sheets.map((s) => (
            <div
              key={s.id}
              className={`bb-wsheet is-${s.state}`}
              onAnimationEnd={(e) => e.target === e.currentTarget && send({ type: "settled", id: s.id, live })}
              {...(s.state === "loading" || (s.state === "under" && cut === 0) ? { inert: "" } : {})}
            >
              <WidgetFrame
                page={{ look: s.look, tone: s.tone, scene: s.scene, feed: s.feed, strings }}
                title={`${LOOK_INFO[s.look].name} on a ${s.scene === "home" ? "home" : "product"} page`}
                width={paper}
                height={height / scale}
                scale={scale}
                onReady={(view) => ready(s.id, view)}
              />
            </div>
          ))}
        {(moving || canPull) && (
          <div
            className={`bb-pull${moving ? ` is-${moving.state}` : ""}`}
            role="slider"
            tabIndex={0}
            aria-label="Pull to compare with the look that is live"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(cut)}
            aria-valuetext={live ? `${Math.round(cut)}% ${LOOK_INFO[live].name}, live now` : undefined}
            onKeyDown={nudge}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setHeld(true);
            }}
            onPointerMove={(e) => held && drag(e)}
            onPointerUp={() => setHeld(false)}
            onPointerCancel={() => setHeld(false)}
          >
            {live && cut > 24 && <span className="bb-pull__tag bb-pull__tag--live">Live now: {LOOK_INFO[live].name}</span>}
            {top && canPull && cut > 2 && cut < 82 && <span className="bb-pull__tag">Preview: {LOOK_INFO[top.look].name}</span>}
            <span className="bb-pull__grip" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />
              </svg>
              {canPull && cut <= 2 && <em>Compare</em>}
            </span>
          </div>
        )}
        {feed.example && <span className="bb-desk__example">Example</span>}
      </div>
    </div>
  );
}
