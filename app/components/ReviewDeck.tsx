import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Icon, Stars } from "./brand";
import { timeAgo } from "./Stars";
import { Stage, type StageControls, type StageReview } from "./Stage";

export interface DeckReview extends StageReview {
  product: string;
  verified: boolean;
  createdAt: string;
  photo: string | null;
  mediaCount: number;
}

type Verdict = "published" | "rejected";
/** React 18 only passes `inert` through as a string attribute. */
const inert = (on: boolean) => (on ? ({ inert: "" } as Record<string, string>) : {});
const SWIPE = 105;

interface DeckProps {
  queue: DeckReview[];
  /** Reviews waiting in total; the queue holds the first few. */
  waiting: number;
  printed: StageReview[];
  level: number;
  onDecide: (id: string, status: Verdict | "pending") => void;
  onReply: (id: string, text: string) => void;
}

/** Waiting reviews as a stack of real cards: throw right to publish, left to hide, flip to reply. */
export function ReviewDeck({ queue, waiting, printed, level, onDecide, onReply }: DeckProps) {
  const [gone, setGone] = useState<Array<{ id: string; verdict: Verdict }>>([]);
  const [flipped, setFlipped] = useState(false);
  const [reply, setReply] = useState("");
  const [hint, setHint] = useState(0);
  const stage = useRef<StageControls | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const busy = useRef(false);

  const cards = queue.filter((r) => !gone.some((g) => g.id === r.id));
  const current = cards[0];
  const left = Math.max(0, waiting - gone.filter((g) => queue.some((r) => r.id === g.id)).length);

  const decide = async (verdict: Verdict) => {
    const el = top.current;
    if (!current || !el || busy.current) return;
    busy.current = true;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = el.closest<HTMLElement>(".bb-stage");
    const a = el.getBoundingClientRect();
    const b = root?.querySelector("[data-anchor]")?.getBoundingClientRect();
    const r = root?.getBoundingClientRect();
    if (!still) {
      const from = getComputedStyle(el).transform;
      const to =
        verdict === "published" && b
          ? `translate3d(${b.left + b.width / 2 - a.left - a.width / 2}px, ${b.top + b.height / 2 - a.top - a.height / 2}px, 0) rotate(38deg) scale(0.08)`
          : `translate3d(-${a.width * 1.5}px, 90px, 0) rotate(-32deg) scale(0.86)`;
      if (verdict === "published" && r) stage.current?.addReview({ x: a.left - r.left + a.width * 0.7, y: a.top - r.top + a.height / 2 });
      await el.animate(
        [
          { transform: from, opacity: 1 },
          { opacity: 1, offset: 0.7 },
          { transform: to, opacity: 0 },
        ],
        {
          duration: verdict === "published" ? 620 : 420,
          easing: "cubic-bezier(.45,0,.55,1)",
          fill: "forwards",
        },
      ).finished;
    }
    setGone((g) => [...g, { id: current.id, verdict }]);
    setFlipped(false);
    setReply("");
    setHint(0);
    onDecide(current.id, verdict);
    busy.current = false;
  };

  const undo = () => {
    const last = gone[gone.length - 1];
    if (!last || busy.current) return;
    setGone((g) => g.slice(0, -1));
    onDecide(last.id, "pending");
  };

  // Arrow keys work while the deck is on screen and nobody is typing.
  const actions = useRef({ decide, undo });
  useEffect(() => {
    actions.current = { decide, undo };
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const { decide, undo } = actions.current;
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT|S-)/.test(el.tagName)) return;
      const r = deck.current?.getBoundingClientRect();
      if (!r || r.bottom < 80 || r.top > innerHeight - 80) return;
      if (e.key === "ArrowRight") void decide("published");
      else if (e.key === "ArrowLeft") void decide("rejected");
      else if (e.key.toLowerCase() === "r") setFlipped((f) => !f);
      else if (e.key.toLowerCase() === "z") undo();
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const down = (e: ReactPointerEvent) => {
    if (busy.current || flipped || (e.target as Element).closest("a, button, textarea")) return;
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    top.current?.setPointerCapture(e.pointerId);
    top.current?.classList.add("is-held");
  };
  const move = (e: ReactPointerEvent) => {
    const el = top.current;
    if (!el) return;
    const d = drag.current;
    if (!d) {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--ry", `${x * 12}deg`);
      el.style.setProperty("--rx", `${-y * 10}deg`);
      el.style.setProperty("--gx", `${(x + 0.5) * 100}%`);
      el.style.setProperty("--gy", `${(y + 0.5) * 100}%`);
      return;
    }
    const dx = e.clientX - d.x;
    const dy = (e.clientY - d.y) * 0.35;
    el.style.setProperty("--dx", `${dx}px`);
    el.style.setProperty("--dy", `${dy}px`);
    el.style.setProperty("--rz", `${dx * 0.055}deg`);
    el.style.setProperty("--ry", `${dx * 0.07}deg`);
    setHint(Math.max(-1, Math.min(1, dx / SWIPE)));
  };
  const settle = () => {
    const el = top.current;
    drag.current = null;
    el?.classList.remove("is-held");
    for (const v of ["--dx", "--dy", "--rz", "--ry", "--rx"]) el?.style.removeProperty(v);
    setHint(0);
  };
  const release = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const fast = Math.abs(dx) / Math.max(1, performance.now() - d.t) > 0.65 && Math.abs(dx) > 40;
    if (Math.abs(dx) > SWIPE || fast) {
      drag.current = null;
      void decide(dx > 0 ? "published" : "rejected");
    } else settle();
  };

  return (
    <Stage scene="star" floor className="bb-deck" reviews={printed} level={level} handle={stage} label="Reviews waiting for approval">
      <div className="bb-deck__star" data-anchor="0" />
      <div className="bb-deck__copy" data-quiet="">
        {current ? (
          <>
            <h2>
              <span className="bb-num">{left}</span> waiting for you
            </h2>
            <p>Throw a review right and it joins your star. Throw it left to hide it.</p>
          </>
        ) : (
          <>
            <h2>All caught up</h2>
            <p>{left ? "Loading the next ones." : "Every review has an answer. New ones land here."}</p>
          </>
        )}
        <dl className="bb-keys">
          <div>
            <dt>→</dt>
            <dd>Publish</dd>
          </div>
          <div>
            <dt>←</dt>
            <dd>Hide</dd>
          </div>
          <div>
            <dt>R</dt>
            <dd>Reply</dd>
          </div>
          <div>
            <dt>Z</dt>
            <dd>Undo</dd>
          </div>
        </dl>
      </div>

      <div className="bb-deck__pile" ref={deck}>
        {cards
          .slice(0, 4)
          .reverse()
          .map((r) => {
            const depth = cards.indexOf(r);
            const isTop = depth === 0;
            return (
              <div
                key={r.id}
                ref={isTop ? top : undefined}
                className={`bb-pcard${isTop && flipped ? " is-flipped" : ""}`}
                style={{ ["--d" as string]: depth, zIndex: 10 - depth }}
                aria-hidden={!isTop}
                onPointerDown={isTop ? down : undefined}
                onPointerMove={isTop ? move : undefined}
                onPointerUp={isTop ? release : undefined}
                onPointerCancel={isTop ? settle : undefined}
                onPointerLeave={isTop ? () => !drag.current && settle() : undefined}
              >
                <div className="bb-pcard__in">
                  <div className="bb-pcard__face" {...inert(isTop && flipped)}>
                    {r.photo && (
                      <div className="bb-pcard__photo">
                        <img src={r.photo} alt={`From ${r.author}`} draggable={false} />
                        {r.mediaCount > 1 && <span>+{r.mediaCount - 1}</span>}
                      </div>
                    )}
                    <div className="bb-pcard__text">
                      <Stars rating={r.rating} size="lg" />
                      {r.title && <h3>{r.title}</h3>}
                      <p>{r.body}</p>
                    </div>
                    <div className="bb-pcard__who">
                      <span>
                        <b>{r.author}</b>
                        {r.verified && (
                          <em>
                            <Icon name="check" size={12} /> Verified buyer
                          </em>
                        )}
                      </span>
                      <span>
                        {r.product}, {timeAgo(r.createdAt)}
                      </span>
                    </div>
                    {isTop && (
                      <>
                        <span className="bb-stamp bb-stamp--yes" style={{ opacity: Math.max(0, hint) }}>
                          Publish
                        </span>
                        <span className="bb-stamp bb-stamp--no" style={{ opacity: Math.max(0, -hint) }}>
                          Hide
                        </span>
                      </>
                    )}
                  </div>
                  {isTop && (
                    <form
                      className="bb-pcard__back"
                      {...inert(!flipped)}
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!reply.trim()) return;
                        onReply(r.id, reply.trim());
                        setFlipped(false);
                      }}
                    >
                      <label htmlFor="bb-quick-reply">Reply to {r.author}</label>
                      <textarea
                        id="bb-quick-reply"
                        value={reply}
                        maxLength={3000}
                        placeholder="Thank them, or help fix what went wrong. Everyone can see it under the review."
                        onChange={(e) => setReply(e.target.value)}
                      />
                      <div>
                        <button type="button" className="bb-btn" onClick={() => setFlipped(false)}>
                          Back
                        </button>
                        <button type="submit" className="bb-btn bb-btn--dark" disabled={!reply.trim()}>
                          Save reply
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            );
          })}
        {!current && (
          <div className="bb-deck__done">
            <Icon name="check" />
          </div>
        )}
      </div>

      <div className="bb-deck__acts">
        <button type="button" data-glass="28" className="bb-glass bb-round" disabled={!current} onClick={() => void decide("rejected")}>
          <Icon name="x" size={20} /> Hide
        </button>
        <button type="button" data-glass="28" className="bb-glass bb-round" disabled={!current} aria-pressed={flipped} onClick={() => setFlipped((f) => !f)}>
          <Icon name="chat" size={20} /> Reply
        </button>
        {gone.length > 0 && (
          <button type="button" data-glass="28" className="bb-glass bb-round" onClick={undo}>
            <Icon name="refresh" size={19} /> Undo
          </button>
        )}
        <button type="button" className="bb-round bb-round--go" disabled={!current} onClick={() => void decide("published")}>
          <Icon name="check" size={20} /> Publish
        </button>
      </div>
    </Stage>
  );
}
