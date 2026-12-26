import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Look } from "../lib/looks";
import { Icon, StarIcon } from "./brand";

const Lines = ({ of }: { of: number[] }) => (
  <>
    {of.map((w, i) => (
      <i key={i} className="bb-l" style={{ width: `${w}%` }} />
    ))}
  </>
);
const Five = () => (
  <span className="bb-five">
    {[0, 1, 2, 3, 4].map((i) => (
      <StarIcon key={i} />
    ))}
  </span>
);
const Note = ({ of, className = "" }: { of: number[]; className?: string }) => (
  <span className={`bb-wslip ${className}`}>
    <Five />
    <Lines of={of} />
  </span>
);

/** Small moving drawings of each widget, made of shapes only and cut from the look on show. */
const PORTRAITS: Record<string, ReactNode> = {
  "star-rating": (
    <>
      <Five />
      <i className="bb-l" style={{ width: 54 }} />
    </>
  ),
  "product-reviews": (
    <>
      <span className="bb-wslip bb-port__sum">
        <Five />
        <span>
          <Lines of={[96, 34, 12]} />
        </span>
      </span>
      <Note of={[90, 70]} />
      <Note of={[80, 95, 40]} />
      <Note of={[60, 88]} />
    </>
  ),
  questions: (
    <>
      <span className="bb-wslip bb-port__ask">
        <Lines of={[86, 48]} />
      </span>
      <span className="bb-wslip bb-port__reply">
        <Lines of={[92, 74, 30]} />
      </span>
    </>
  ),
  "reviews-carousel": (
    <span className="bb-port__track">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Note key={i} of={i % 2 ? [84, 62] : [70, 92, 44]} />
      ))}
    </span>
  ),
  "trust-badge": (
    <span className="bb-wslip bb-port__badge">
      <b>
        <StarIcon />
      </b>
      <span>
        <Lines of={[90, 60]} />
      </span>
      <Icon name="check" />
    </span>
  ),
  "all-reviews": (
    <span className="bb-port__wall">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <Note key={i} of={[[90, 60], [76, 94, 40], [66, 84], [94, 52, 78]][i % 4]} />
      ))}
    </span>
  ),
  "brainbox-core": (
    <>
      <span className="bb-port__search">
        <Lines of={[42, 78]} />
        <Five />
        <Lines of={[64]} />
      </span>
      <span className="bb-port__tab">
        <StarIcon />
      </span>
    </>
  ),
};

export interface Spot {
  handle: string;
  name: string;
  line: string;
  /** Opens the theme editor with the widget ready to place. */
  add: string;
  /** Opens the theme editor on the page the widget is on. */
  edit: string;
}

function SpotOnPage({ spot, state, onReturn }: { spot: Spot; state: "on" | "off" | "checking" | "unknown"; onReturn?: ReactNode }) {
  const on = state === "on";
  return (
    <div className={`bb-spot is-${state} bb-spot--${spot.handle}`}>
      <div className="bb-port" aria-hidden="true">
        {PORTRAITS[spot.handle]}
      </div>
      <div className="bb-spot__text">
        <h3>
          {spot.name}
          {on && (
            <span className="bb-spot__on">
              <Icon name="check" size={13} /> On your theme
            </span>
          )}
        </h3>
        <p>{spot.line}</p>
        {onReturn}
      </div>
      {state === "checking" ? (
        <span className="bb-spot__wait">Checking</span>
      ) : (
        <a className="bb-btn" href={on ? spot.edit : spot.add} target="_blank" rel="noreferrer" aria-label={`${on ? "Edit" : "Add"} ${spot.name} in the theme editor`}>
          {on ? "Edit" : "Add"}
        </a>
      )}
    </div>
  );
}

const Row = () => (
  <div className="bb-plan-page__top" aria-hidden="true">
    <i className="bb-l" style={{ width: 44 }} />
    <span>
      <i className="bb-l" />
      <i className="bb-l" />
      <i className="bb-l" />
    </span>
  </div>
);

interface WidgetMapProps {
  look: Look;
  spots: Record<string, Spot>;
  /** Block handle -> live on the published theme. */
  active: Record<string, boolean>;
  loading: boolean;
  unavailable: boolean;
}

/** The store as a plan: three pages with every widget drawn where it goes. */
export function WidgetMap({ look, spots, active, loading, unavailable }: WidgetMapProps) {
  const root = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const watch = new IntersectionObserver((es) => setSeen(es[es.length - 1].isIntersecting), { rootMargin: "80px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const spot = (handle: string) => <SpotOnPage spot={spots[handle]} state={loading ? "checking" : unavailable ? "unknown" : active[handle] ? "on" : "off"} />;

  return (
    <div className={`bb-map${seen ? " is-moving" : ""}`} ref={root} data-look={look}>
      <section className="bb-plan-page">
        <h2>Product page</h2>
        <Row />
        <div className="bb-plan-page__pdp">
          <i className="bb-plan-page__pic" aria-hidden="true" />
          <div>
            <i className="bb-l bb-l--big" style={{ width: "64%" }} aria-hidden="true" />
            {spot("star-rating")}
          </div>
        </div>
        {spot("product-reviews")}
        {spot("questions")}
      </section>
      <section className="bb-plan-page">
        <h2>Home page</h2>
        <Row />
        <div className="bb-plan-page__hero" aria-hidden="true">
          <i className="bb-l bb-l--big" style={{ width: "46%" }} />
          <i className="bb-l" style={{ width: "28%" }} />
        </div>
        {spot("reviews-carousel")}
        {spot("trust-badge")}
      </section>
      <section className="bb-plan-page">
        <h2>Other pages</h2>
        <Row />
        {spot("all-reviews")}
        {spot("brainbox-core")}
      </section>
    </div>
  );
}
