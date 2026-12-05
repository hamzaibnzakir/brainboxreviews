import type { ReactNode } from "react";
import { Link } from "react-router";
import { PRO_ANNUAL_MONTHLY, PRO_ONLY, PRO_PRICE, PRO_TRIAL_DAYS, type ProFeature } from "../lib/plans";
import { Icon } from "./brand";

/** Small "Pro" chip next to a title. */
export function ProChip() {
  return (
    <span className="bb-chip bb-chip--pro">
      <Icon name="sparkle" size={12} /> Pro
    </span>
  );
}

/** Shown in place of a Pro feature on the Free plan. */
export function ProUpsell({ feature, children }: { feature: ProFeature; children?: ReactNode }) {
  return (
    <div className="bb-upsell">
      <div className="bb-upsell__text">
        <b>
          <Icon name="lock" size={14} /> {PRO_ONLY[feature]} is a Pro feature
        </b>
        <p>
          {children ?? null} Pro is ${PRO_PRICE}/month, or ${PRO_ANNUAL_MONTHLY}/month billed yearly, with a {PRO_TRIAL_DAYS}-day free trial.
        </p>
      </div>
      <Link to="/app/plans" className="bb-btn bb-btn--primary">
        Try Pro free <Icon name="arrow" />
      </Link>
    </div>
  );
}

export const PRO_REQUIRED = { ok: false, message: "This is a Pro feature. Upgrade on the Plans page to use it." } as const;
