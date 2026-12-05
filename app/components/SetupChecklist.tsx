import { useState } from "react";
import { Icon } from "./brand";

export interface SetupStep {
  id: string;
  title: string;
  desc: string;
  href: string;
  /** "/app/..." opens inside the app; anything else opens in a new tab. */
  cta: string;
  done: boolean;
  /** Steps whose status comes from the theme are unknown until the check finishes. */
  checking?: boolean;
  optional?: boolean;
}

/** Shopify-style setup guide: one row per task, the next open task expanded. */
export function SetupChecklist({ steps, checking, onRefresh }: { steps: SetupStep[]; checking: boolean; onRefresh: () => void }) {
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done && !s.checking)?.id ?? null;
  const [openId, setOpenId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const current = openId ?? next;
  const pct = Math.round((done / steps.length) * 100);
  const required = steps.filter((s) => !s.optional);
  const allRequiredDone = required.every((s) => s.done);

  if (done === steps.length && collapsed) return null;

  return (
    <section className="bb-card bb-card--flush bb-fade">
      <div className="bb-setup__top">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 className="bb-card__title">{allRequiredDone ? "Get more out of BrainBox" : "Setup guide"}</h2>
          <p className="bb-card__sub">
            {checking ? "Checking your published theme…" : allRequiredDone ? "The essentials are live. These extras bring in more reviews." : "Theme steps open your theme editor with the block already placed. Save there and this list updates."}
          </p>
        </div>
        <div className="bb-setup__progress">
          <span className="bb-num">
            {done} of {steps.length} done
          </span>
          <div className="bb-meter">
            <i style={{ width: `${pct}%` }} />
          </div>
          <button type="button" className="bb-link" onClick={onRefresh} disabled={checking}>
            <Icon name="refresh" size={14} /> {checking ? "Checking" : "Re-check"}
          </button>
          {done === steps.length && (
            <button type="button" className="bb-link" onClick={() => setCollapsed(true)}>
              Hide
            </button>
          )}
        </div>
      </div>
      {steps.map((s) => {
        const open = current === s.id && !s.done;
        const internal = s.href.startsWith("/app");
        return (
          <div key={s.id} className={`bb-task${s.done ? " bb-task--done" : ""}${open ? " bb-task--open" : ""}${s.checking ? " bb-task--checking" : ""}`}>
            <button type="button" className="bb-task__row" aria-expanded={open} onClick={() => setOpenId(open ? "" : s.id)}>
              <span className="bb-check">{s.done && <Icon name="check" />}</span>
              <span className="bb-task__title">{s.title}</span>
              {s.optional && !s.done && <span className="bb-pill bb-pill--plain">Optional</span>}
            </button>
            {open && (
              <div className="bb-task__body">
                <p>{s.desc}</p>
                <s-button variant="primary" href={s.href} target={internal ? undefined : "_blank"}>
                  {s.cta}
                </s-button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
