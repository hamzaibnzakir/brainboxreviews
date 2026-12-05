import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { isTestBilling, syncPlan } from "../lib/billing.server";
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

const ANNUAL_SAVING = Math.round((1 - PRO_ANNUAL_PRICE / (PRO_PRICE * 12)) * 100);
import { Icon, PageHero } from "../components/brand";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing } = await authenticate.admin(request);
  const { plan, subscription } = await syncPlan(session.shop, billing);
  return { plan, subscription, test: isTestBilling() };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, billing } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const store = session.shop.replace(".myshopify.com", "");

  if (intent === "upgrade") {
    // Redirects the merchant to Shopify's approval page; returns to the plans page.
    await billing.request({
      plan: form.get("billing") === "annual" ? PRO_ANNUAL_PLAN : PRO_PLAN,
      isTest: isTestBilling(),
      returnUrl: `https://admin.shopify.com/store/${store}/apps/${process.env.SHOPIFY_API_KEY}/app/plans`,
    });
  }

  if (intent === "cancel") {
    const { subscription } = await syncPlan(session.shop, billing);
    if (subscription) {
      await billing.cancel({ subscriptionId: subscription.id, isTest: isTestBilling(), prorate: true });
      await db.shopSettings.update({ where: { shop: session.shop }, data: { plan: "free" } });
    }
  }
  return null;
};

export default function PlansPage() {
  const { plan, subscription, test } = useLoaderData<typeof loader>();
  const nav = useNavigation();
  const busy = nav.state !== "idle";
  const pro = isPro(plan);

  return (
    <s-page heading="Plans" inlineSize="large">
      <PageHero
        icon="card"
        eyebrow="Plans & billing"
        title="Every feature is free."
        accent="Pro removes the watermark."
        sub={`Pro starts with a ${PRO_TRIAL_DAYS}-day free trial. Billing goes through your Shopify invoice and you can cancel anytime.`}
      />
      <div className="bb-stack">
        {test && (
          <s-banner tone="info" heading="Test billing">
            Charges are test charges on this server, so nobody is billed.
          </s-banner>
        )}
        <div className="bb-pricing">
          {(["free", "pro"] as const).map((key) => {
            const p = PLAN_FEATURES[key];
            const current = (key === "pro") === pro;
            const isProCard = key === "pro";
            return (
              <section key={key} className={`bb-card bb-price bb-fade${isProCard ? " bb-price--featured" : ""}`}>
                <div className="bb-price__name">
                  <span>{p.label}</span>
                  {current ? (
                    <span className="bb-chip bb-chip--published">Current plan</span>
                  ) : (
                    isProCard && <span className="bb-chip bb-chip--blue">{PRO_TRIAL_DAYS} days free</span>
                  )}
                </div>
                <div>
                  <div className="bb-price__amount">
                    {isProCard ? `$${PRO_PRICE}` : "$0"}
                    <small> / month</small>
                  </div>
                  <div className="bb-price__note">
                    {isProCard ? (
                      <>
                        or <b>${PRO_ANNUAL_MONTHLY}/month</b> billed yearly (${PRO_ANNUAL_PRICE}) <span className="bb-chip bb-chip--published">Save {ANNUAL_SAVING}%</span>
                      </>
                    ) : (
                      p.price
                    )}
                  </div>
                </div>
                <ul className="bb-checks">
                  {p.features.map((f) => (
                    <li key={f}>
                      <Icon name="check" />
                      {f}
                    </li>
                  ))}
                </ul>
                <div>
                  {isProCard && !pro && (
                    <div className="bb-stack bb-stack--tight">
                      <Form method="post">
                        <input type="hidden" name="intent" value="upgrade" />
                        <input type="hidden" name="billing" value="annual" />
                        <button type="submit" className="bb-btn bb-btn--primary bb-btn--block" disabled={busy}>
                          Yearly: ${PRO_ANNUAL_MONTHLY}/month, billed ${PRO_ANNUAL_PRICE}/year <Icon name="arrow" />
                        </button>
                      </Form>
                      <Form method="post">
                        <input type="hidden" name="intent" value="upgrade" />
                        <input type="hidden" name="billing" value="monthly" />
                        <button type="submit" className="bb-btn bb-btn--block" disabled={busy}>
                          Monthly: ${PRO_PRICE}/month
                        </button>
                      </Form>
                    </div>
                  )}
                  {isProCard && pro && subscription && (
                    <Form
                      method="post"
                      onSubmit={(e) => {
                        if (!confirm("Cancel Pro? The BrainBox watermark comes back and emails drop to the free limit.")) e.preventDefault();
                      }}
                    >
                      <input type="hidden" name="intent" value="cancel" />
                      <button type="submit" className="bb-btn bb-btn--block" disabled={busy}>
                        Cancel Pro
                      </button>
                    </Form>
                  )}
                  {!isProCard && (
                    <button type="button" className="bb-btn bb-btn--block" disabled>
                      {current ? "Your current plan" : "Included"}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
        <div className="bb-trust">
          <span>
            <Icon name="lock" /> Billed securely by Shopify
          </span>
          <span>
            <Icon name="shield" /> Cancel anytime
          </span>
          <span>
            <Icon name="check" /> No charge during the trial
          </span>
        </div>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
