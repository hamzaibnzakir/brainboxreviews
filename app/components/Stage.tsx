import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { CSSProperties, ReactNode, Ref } from "react";
import type { SceneName, StageHandle, StageReview } from "../lib/stage/engine";

export type { StageReview };

/** What a page can ask its stage to do. Safe to call before the renderer has loaded. */
export type StageControls = Pick<StageHandle, "addReview" | "burst" | "closeCard">;

interface StageProps {
  scene: SceneName;
  reviews?: StageReview[];
  level?: number;
  flow?: number;
  gather?: boolean;
  spin?: boolean;
  onPick?: (review: StageReview | null) => void;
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
export function Stage({ scene, reviews = NONE, level = 1, flow, gather, spin, onPick, handle, className = "", style, label, children }: StageProps) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const stage = useRef<StageHandle | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "flat">("loading");
  const latest = useRef({ reviews, level, flow, gather, spin, onPick });

  useEffect(() => {
    latest.current = { reviews, level, flow, gather, spin, onPick };
    const s = stage.current;
    if (!s) return;
    s.setReviews(reviews);
    s.setLevel(level);
    if (flow !== undefined) s.setFlow(flow);
    if (gather !== undefined) s.setGather(gather);
    s.setSpin(Boolean(spin));
  }, [reviews, level, flow, gather, spin, onPick]);

  useImperativeHandle(
    handle,
    () => ({
      addReview: (from) => stage.current?.addReview(from),
      burst: () => stage.current?.burst(),
      closeCard: () => stage.current?.closeCard(),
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
        if (gone || !root.current) return;
        const now = latest.current;
        stage.current = createStage(root.current, el, {
          scene,
          reviews: now.reviews,
          level: now.level,
          flow: now.flow,
          gather: now.gather,
          onPick: now.onPick ? (r) => latest.current.onPick?.(r) : undefined,
          onReady: () => !gone && setState("ready"),
          onFail: () => !gone && setState("flat"),
        });
        if (now.spin) stage.current.setSpin(true);
      } catch {
        if (!gone) setState("flat");
      }
    };
    // Let the page paint and become usable first.
    const idle = window.requestIdleCallback?.(() => void load(), { timeout: 600 });
    const timer = idle === undefined ? window.setTimeout(() => void load(), 60) : 0;
    return () => {
      gone = true;
      if (idle !== undefined) window.cancelIdleCallback(idle);
      clearTimeout(timer);
      stage.current?.destroy();
      stage.current = null;
    };
  }, [scene]);

  return (
    <section ref={root} className={`bb-stage bb-stage--${scene} is-${state} ${className}`.trim()} style={style} aria-label={label}>
      <div className="bb-stage__canvas" ref={canvas} aria-hidden="true" />
      {children}
    </section>
  );
}
