import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { CSSProperties, ReactNode, Ref } from "react";
import type { SceneName, StageHandle, StageHistory, StagePick, StageReview } from "../lib/stage/engine";

export type { StageHistory, StagePick, StageReview };

/** What a page can ask its stage to do. Safe to call before the renderer has loaded. */
export type StageControls = Pick<StageHandle, "addReview" | "burst" | "closeCard" | "show">;

interface StageProps {
  scene: SceneName;
  reviews?: StageReview[];
  level?: number;
  flow?: number;
  gather?: boolean;
  spin?: boolean;
  history?: StageHistory;
  waiting?: StageReview[];
  /** Lights only the reviews with this rating. 0 lights them all. */
  only?: number;
  /** Stands the objects on a glossy floor. */
  floor?: boolean;
  onPick?: (pick: StagePick | null) => void;
  onPoint?: (rank: number | null) => void;
  handle?: Ref<StageControls | null>;
  className?: string;
  style?: CSSProperties;
  label?: string;
  children?: ReactNode;
}

const NONE: StageReview[] = [];

/**
 * A card with the live 3D scene behind its content. The content is normal HTML and shows
 * straight away; the renderer loads afterwards. Without WebGL the card keeps a plain
 * violet background and CSS glass.
 */
export function Stage({ scene, reviews = NONE, level = 1, flow, gather, spin, history, waiting = NONE, only = 0, floor, onPick, onPoint, handle, className = "", style, label, children }: StageProps) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const stage = useRef<StageHandle | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "flat">("loading");
  const latest = useRef({ reviews, level, flow, gather, spin, history, waiting, only, onPick, onPoint });

  useEffect(() => {
    latest.current = { reviews, level, flow, gather, spin, history, waiting, only, onPick, onPoint };
    const s = stage.current;
    if (!s) return;
    s.setReviews(reviews);
    s.setHistory(history);
    s.setWaiting(waiting);
    s.setLevel(level);
    s.setOnly(only);
    if (flow !== undefined) s.setFlow(flow);
    if (gather !== undefined) s.setGather(gather);
    s.setSpin(Boolean(spin));
  }, [reviews, level, flow, gather, spin, history, waiting, only, onPick, onPoint]);

  useImperativeHandle(
    handle,
    () => ({
      addReview: (from, review) => stage.current?.addReview(from, review),
      burst: () => stage.current?.burst(),
      closeCard: (joins) => stage.current?.closeCard(joins),
      show: (review) => stage.current?.show(review),
    }),
    [],
  );

  useEffect(() => {
    let gone = false;
    const host = canvas.current;
    // A fresh canvas per mount: a released WebGL context can't be used again.
    const el = document.createElement("canvas");
    host?.replaceChildren(el);
    const load = async () => {
      try {
        const { createStage } = await import("../lib/stage/engine");
        // Shopify can load the app before it shows it. The scene is built to size, so wait for one.
        while (!gone && root.current && !root.current.clientWidth) await new Promise((r) => setTimeout(r, 120));
        if (gone || !root.current) return;
        const now = latest.current;
        stage.current = createStage(root.current, el, {
          scene,
          reviews: now.reviews,
          level: now.level,
          flow: now.flow,
          gather: now.gather,
          history: now.history,
          waiting: now.waiting,
          onPick: now.onPick ? (r) => latest.current.onPick?.(r) : undefined,
          onPoint: now.onPoint ? (r) => latest.current.onPoint?.(r) : undefined,
          onReady: () => !gone && setState("ready"),
          onFail: () => !gone && setState("flat"),
        });
        if (now.spin) stage.current.setSpin(true);
        if (now.only) stage.current.setOnly(now.only);
      } catch (error) {
        console.error("[brainbox] 3D could not start", error);
        if (!gone) setState("flat");
      }
    };
    // Never leave the card empty. After a few seconds, nudge the renderer and show the drawn star;
    // the real one takes over whenever it is ready.
    const nudge = window.setTimeout(() => {
      setState((s) => (s === "loading" ? "flat" : s));
      if (!document.hidden) stage.current?.wake();
    }, 5000);
    // Let the page paint and become usable first.
    const idle = window.requestIdleCallback?.(() => void load(), { timeout: 600 });
    const timer = idle === undefined ? window.setTimeout(() => void load(), 60) : 0;
    return () => {
      gone = true;
      if (idle !== undefined) window.cancelIdleCallback(idle);
      clearTimeout(timer);
      clearTimeout(nudge);
      stage.current?.destroy();
      stage.current = null;
    };
  }, [scene]);

  return (
    <section ref={root} className={`bb-stage bb-stage--${scene} is-${state} ${className}`.trim()} style={{ ["--level" as string]: level, ...style }} data-floor={floor ? "" : undefined} aria-label={label}>
      <div className="bb-stage__canvas" ref={canvas} aria-hidden="true" />
      {children}
    </section>
  );
}
