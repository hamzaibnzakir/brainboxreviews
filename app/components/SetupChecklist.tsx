import { useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { ExternalLink, Icon } from "./brand";

export interface SetupStep {
  id: string;
  title: string;
  desc: string;
  /** Short label used in the completed list. */
  doneLabel: string;
  href: string;
  /** "/app/..." opens inside the app; anything else opens in a new tab. */
  cta: string;
  mock: ReactNode;
  done: boolean;
  /** Steps whose status comes from the theme are unknown until the check finishes. */
  checking?: boolean;
  optional?: boolean;
}

function StepLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  return href.startsWith("/app") ? (
    <Link to={href} className={className}>
      {children}
    </Link>
  ) : (
    <ExternalLink href={href} className={className}>
      {children}
    </ExternalLink>
  );
}

export function SetupChecklist({ steps, checking, onRefresh }: { steps: SetupStep[]; checking: boolean; onRefresh: () => void }) {
  const todo = steps.filter((s) => !s.done);
  const done = steps.filter((s) => s.done);
  const required = steps.filter((s) => !s.optional);
  const requiredDone = required.filter((s) => s.done).length;
  const allRequiredDone = requiredDone === required.length;
  const pct = Math.round((done.length / steps.length) * 100);
  const [open, setOpen] = useState(false);

  if (allRequiredDone && todo.length === 0 && !open) {
    return (
      <section className="bb-card bb-setup-done bb-fade">
        <span className="bb-tick bb-tick--lg">
          <Icon name="check" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 className="bb-card__title">Your store is fully set up</h2>
          <p className="bb-card__sub">All {steps.length} steps are done. BrainBox is live on your published theme.</p>
        </div>
        <button type="button" className="bb-btn" onClick={() => setOpen(true)}>
          Review setup
        </button>
      </section>
    );
  }

  return (
    <section className="bb-card bb-setup bb-fade">
      <div className="bb-setup__head">
        <div>
          <h2 className="bb-card__title">Store setup</h2>
          <p className="bb-card__sub">
            {checking
              ? "Checking your published theme…"
              : allRequiredDone
                ? "The essentials are done. These extras help you get more reviews."
                : "Each step opens your theme editor in a new tab with the block in place. Save there and this list updates on its own."}
          </p>
        </div>
        <div className="bb-progress">
          <div className="bb-progress__label">
            <b>
              {done.length} of {steps.length}
            </b>{" "}
            complete
          </div>
          <div className="bb-progress__track">
            <i style={{ width: `${pct}%` }} />
          </div>
          <button type="button" className="bb-link bb-link--btn" onClick={onRefresh} disabled={checking}>
            <Icon name="refresh" size={13} /> {checking ? "Checking" : "Re-check"}
          </button>
        </div>
      </div>

      {todo.length > 0 && (
        <div className="bb-steps">
          {todo.map((s) => (
            <StepLink key={s.id} href={s.href} className={`bb-step${s.checking ? " bb-step--checking" : ""}`}>
              <div className="bb-step__shot">{s.mock}</div>
              <div className="bb-step__body">
                <div className="bb-step__row">
                  <span className="bb-step__circle" aria-hidden="true" />
                  <span className="bb-step__title">{s.title}</span>
                  {s.optional && <span className="bb-chip bb-chip--neutral bb-step__opt">Optional</span>}
                </div>
                <div className="bb-step__desc">{s.desc}</div>
                <span className="bb-step__cta">
                  {s.cta} <Icon name={s.href.startsWith("/app") ? "arrow" : "external"} />
                </span>
              </div>
            </StepLink>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <div className="bb-done">
          <span className="bb-done__label">Completed</span>
          <div className="bb-done__list">
            {done.map((s) => (
              <StepLink key={s.id} href={s.href} className="bb-done__item">
                <span className="bb-tick">
                  <Icon name="check" />
                </span>
                {s.doneLabel}
              </StepLink>
            ))}
          </div>
          {open && (
            <button type="button" className="bb-link bb-link--btn" onClick={() => setOpen(false)}>
              Collapse
            </button>
          )}
        </div>
      )}
    </section>
  );
}
