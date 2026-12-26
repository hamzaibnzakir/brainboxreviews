import type { ReactNode } from "react";
import { PRO_ANNUAL_MONTHLY, PRO_ONLY, PRO_TRIAL_DAYS, type ProFeature } from "../lib/plans";
import { Icon, Tile } from "./brand";

/** Small "Pro" chip next to a title. */
export function ProChip() {
  return (
    <span className="bb-pro">
      <Icon name="sparkle" /> PRO
    </span>
  );
}

/** Shown in place of a Pro feature on the Free plan. */
export function ProUpsell({ feature, children }: { feature: ProFeature; children?: ReactNode }) {
  return (
    <div className="bb-upsell">
      <Tile name="lock" />
      <div className="bb-upsell__text">
        <b>{PRO_ONLY[feature]} {feature === "googleFeed" ? "is" : "are"} part of Pro</b>
        <p>
          {children ? <>{children} </> : null}From ${PRO_ANNUAL_MONTHLY}/month, free for {PRO_TRIAL_DAYS} days.
        </p>
      </div>
      <s-button href="/app/plans" variant="primary">
        Try Pro free
      </s-button>
    </div>
  );
}

export const PRO_REQUIRED = { ok: false, message: "This is a Pro feature. Upgrade on the Plans page to use it." } as const;
