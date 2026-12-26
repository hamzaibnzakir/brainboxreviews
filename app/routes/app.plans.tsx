import { useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { syncPlan, testBillingFor } from "../lib/billing.server";
import { aiConfigured } from "../lib/ai.server";
import {
  PLAN_FEATURES,
  PRO_ANNUAL_PLAN,
  PRO_ANNUAL_PRICE,
  PRO_PLAN,
  PRO_PRICE,
  PRO_ANNUAL_MONTHLY,
  PRO_TRIAL_DAYS,
  isPro,
} from "../lib/plans";

import { Icon } from "../components/brand";
import { Stage } from "../components/Stage";

const ANNUAL_SAVING = Math.round((1 - PRO_ANNUAL_PRICE / (PRO_PRICE * 12)) * 100);

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  const test = await testBillingFor(session.shop, admin);
  const { plan, subscription } = await syncPlan(session.shop, billing, test);
  return { plan, subscription, test, aiReady: aiConfigured() };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  const isTest = await testBillingFor(session.shop, admin);
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const store = session.shop.replace(".myshopify.com", "");

  if (intent === "upgrade" || intent === "switch") {
    // Redirects the merchant to Shopify's approval page; returns to the plans page.
    // "switch" moves an active Pro subscription between monthly and yearly billing:
    // approving the new charge replaces the current one.
    // The billing period must be named explicitly. Never fall back to monthly silently:
    // a merchant who picked yearly has to be asked to approve the yearly charge.
    const period = String(form.get("billing"));
    if (period !== "annual" && period !== "monthly") {
      console.error(`[billing] ${session.shop} sent an unknown billing period: ${period}`);
      return { error: "Choose monthly or yearly billing and try again." };
    }
    console.info(`[billing] ${session.shop} requested ${intent} on the ${period} plan`);
    await billing.request({
      plan: period === "annual" ? PRO_ANNUAL_PLAN : PRO_PLAN,
      isTest,
      returnUrl: `https://admin.shopify.com/store/${store}/apps/${process.env.SHOPIFY_API_KEY}/app/plans`,
    });
  }

  if (intent === "cancel") {
    const { subscription } = await syncPlan(session.shop, billing, isTest);
    if (subscription) {
      await billing.cancel({ subscriptionId: subscription.id, isTest, prorate: true });
      await db.shopSettings.update({ where: { shop: session.shop }, data: { plan: "free" } });
    }
  }
  return null;
};

export default function PlansPage() {
  const { plan, subscription, test, aiReady } = useLoaderData<typeof loader>();
  const nav = useNavigation();
  const busy = nav.state !== "idle";
  const pro = isPro(plan);
  const [yearly, setYearly] = useState(true);
  const free = PLAN_FEATURES.free;
  // AI is listed only once it is switched on for the server.
  const paidFeatures = aiReady
    ? [PLAN_FEATURES.pro.features[0], "AI review summaries and AI reply drafts", ...PLAN_FEATURES.pro.features.slice(1)]
    : PLAN_FEATURES.pro.features;
  const paid = PLAN_FEATURES.pro;

  return (
    <s-page heading="Plans" inlineSize="large">
      <div className="bb-page">
        {test && (
          <s-banner tone="info" heading="Test billing">
            This is a development store, so upgrading creates a free test charge.
          </s-banner>
        )}

        <div className="bb-planhead">
          <div>
            <h2 className="bb-card__title" style={{ fontSize: 16 }}>
              {pro ? "You're on Pro" : "Free forever, Pro when you grow"}
            </h2>
            <p className="bb-card__sub">
              Billed through your Shopify invoice. {PRO_TRIAL_DAYS}-day free trial, cancel anytime.
            </p>
          </div>
          {!pro && (
            <div className="bb-billing" role="group" aria-label="Billing period">
              <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>
                Monthly
              </button>
              <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>
                Yearly <span className="bb-save">-{ANNUAL_SAVING}%</span>
              </button>
            </div>
          )}
        </div>

        <div className="bb-plans">
          <section className="bb-card bb-plan bb-fade">
            <div className="bb-plan__name">
              <span>{free.label}</span>
              {!pro && <span className="bb-pill bb-pill--on">Current plan</span>}
            </div>
            <div>
              <div className="bb-plan__price">
                $0<small> / month</small>
              </div>
              <div className="bb-plan__note">Free forever, no card needed.</div>
            </div>
            <ul>
              {free.features.map((f) => (
                <li key={f}>
                  <Icon name="check" />
                  {f}
                </li>
              ))}
            </ul>
            {pro && subscription ? (
              <Form
                method="post"
                onSubmit={(e) => {
                  if (!confirm("Downgrade to Free? Pro ends now, the watermark comes back and emails drop to the free daily limit.")) e.preventDefault();
                }}
              >
                <input type="hidden" name="intent" value="cancel" />
                <button type="submit" className="bb-cta" disabled={busy} style={{ boxShadow: "inset 0 0 0 1px #c9cccf" }}>
                  Downgrade to Free
                </button>
              </Form>
            ) : (
              <button type="button" className="bb-cta" disabled style={{ boxShadow: "inset 0 0 0 1px #e3e3e3" }}>
                Your current plan
              </button>
            )}
          </section>

          <Stage scene="star" className="bb-plan bb-plan--pro" level={1}>
            <div className="bb-plan__star" data-anchor="0" />
            <div className="bb-plan__name">
              <span>
                {paid.label} <span className="bb-pro" style={{ marginLeft: 6 }}>{PRO_TRIAL_DAYS} DAYS FREE</span>
              </span>
              {pro && <span className="bb-pill bb-pill--on">Current plan</span>}
            </div>
            <div data-quiet="">
              <div className="bb-plan__price">
                ${(pro ? subscription?.name === PRO_ANNUAL_PLAN : yearly) ? PRO_ANNUAL_MONTHLY : PRO_PRICE}
                <small> / month</small>
              </div>
              <div className="bb-plan__note">
                {pro
                  ? subscription?.name === PRO_ANNUAL_PLAN
                    ? `Billed yearly ($${PRO_ANNUAL_PRICE})`
                    : "Billed monthly"
                  : yearly
                    ? `$${PRO_ANNUAL_PRICE} billed once a year. Save ${ANNUAL_SAVING}%.`
                    : `Or $${PRO_ANNUAL_MONTHLY}/month billed yearly.`}
              </div>
            </div>
            <ul data-quiet="">
              {paidFeatures.map((f) => (
                <li key={f}>
                  <Icon name="check" />
                  {f}
                </li>
              ))}
            </ul>
            {!pro && (
              <Form method="post">
                <input type="hidden" name="intent" value="upgrade" />
                <button
                  type="submit"
                  name="billing"
                  value={yearly ? "annual" : "monthly"}
                  className="bb-cta"
                  disabled={busy}
                >
                  Start {PRO_TRIAL_DAYS}-day free trial <Icon name="arrow" size={16} />
                </button>
              </Form>
            )}
            {pro && subscription && (
              <Form method="post">
                <input type="hidden" name="intent" value="switch" />
                <button
                  type="submit"
                  name="billing"
                  value={subscription.name === PRO_ANNUAL_PLAN ? "monthly" : "annual"}
                  className="bb-cta"
                  disabled={busy}
                >
                  {subscription.name === PRO_ANNUAL_PLAN
                    ? `Switch to monthly billing ($${PRO_PRICE}/month)`
                    : `Switch to yearly billing ($${PRO_ANNUAL_PRICE}/year)`}{" "}
                  <Icon name="arrow" size={16} />
                </button>
              </Form>
            )}
          </Stage>
        </div>

        <div className="bb-trustrow">
          <span>
            <Icon name="lock" /> Billed securely by Shopify
          </span>
          <span>
            <Icon name="shield" /> Cancel anytime, no questions
          </span>
          <span>
            <Icon name="check" /> Nothing charged during the trial
          </span>
        </div>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
