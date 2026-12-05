import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { isTestBilling, syncPlan } from "../lib/billing.server";
import { PLAN_FEATURES, PRO_PLAN, PRO_PRICE, PRO_TRIAL_DAYS, isPro } from "../lib/plans";
import { Aurora, PageHero } from "../components/brand";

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
      plan: PRO_PLAN,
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
    <s-page heading="Plans">
      <div className="bb-stack">
        <PageHero
          eyebrow={pro ? "Pro plan active" : "Free plan"}
          title="Every feature is free."
          accent="Pro just removes the watermark."
          sub={`Start Pro with a ${PRO_TRIAL_DAYS}-day free trial. Billing goes through your Shopify invoice and you can cancel anytime.`}
        />
        {test && (
          <s-banner tone="info" heading="Test billing">
            Charges are test charges on this server, so nobody is billed.
          </s-banner>
        )}
        <div className="bb-pricing">
          {(["free", "pro"] as const).map((key, i) => {
            const p = PLAN_FEATURES[key];
            const current = (key === "pro") === pro;
            const isProCard = key === "pro";
            return (
              <div key={key} className={`bb-price${isProCard ? " bb-price--pro" : ""}`} style={{ "--i": i } as React.CSSProperties}>
                {isProCard && <Aurora />}
                {current ? <span className="bb-ribbon">Current plan</span> : isProCard && <span className="bb-ribbon">{PRO_TRIAL_DAYS} days free</span>}
                <div className="bb-price__name">{p.label}</div>
                <div className="bb-price__amount">
                  {isProCard ? `$${PRO_PRICE}` : "$0"}
                  <small> /month</small>
                </div>
                <p className="bb-price__note">{p.price}</p>
                <ul>
                  {p.features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                {isProCard && !pro && (
                  <Form method="post">
                    <input type="hidden" name="intent" value="upgrade" />
                    <button type="submit" className="bb-btn bb-btn--star" disabled={busy}>
                      Start {PRO_TRIAL_DAYS}-day free trial <span className="bb-arrow">→</span>
                    </button>
                  </Form>
                )}
                {isProCard && pro && subscription && (
                  <Form
                    method="post"
                    onSubmit={(e) => {
                      if (!confirm("Cancel Pro? The BrainBox watermark comes back and emails drop to the free limit.")) e.preventDefault();
                    }}
                  >
                    <input type="hidden" name="intent" value="cancel" />
                    <button type="submit" className="bb-btn bb-btn--ghost" disabled={busy}>
                      Cancel Pro
                    </button>
                  </Form>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
