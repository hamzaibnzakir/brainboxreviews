import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useNavigation } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { isTestBilling, syncPlan } from "../lib/billing.server";
import { PLAN_FEATURES, PRO_PLAN, PRO_TRIAL_DAYS, isPro } from "../lib/plans";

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
      {test && (
        <s-banner tone="info" heading="Test billing">
          Charges are test charges on this server, so nobody is billed.
        </s-banner>
      )}
      <s-grid gridTemplateColumns="repeat(auto-fit, minmax(260px, 1fr))" gap="base">
        {(["free", "pro"] as const).map((key) => {
          const p = PLAN_FEATURES[key];
          const current = (key === "pro") === pro;
          return (
            <s-section key={key} heading={p.label}>
              <s-stack direction="block" gap="base">
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <s-heading>{p.price}</s-heading>
                  {current && <s-badge tone="success">Current plan</s-badge>}
                </s-stack>
                <s-unordered-list>
                  {p.features.map((f) => (
                    <s-list-item key={f}>{f}</s-list-item>
                  ))}
                </s-unordered-list>
                {key === "pro" && !pro && (
                  <Form method="post">
                    <input type="hidden" name="intent" value="upgrade" />
                    <s-button type="submit" variant="primary" disabled={busy}>
                      Start {PRO_TRIAL_DAYS}-day free trial
                    </s-button>
                  </Form>
                )}
                {key === "pro" && pro && subscription && (
                  <Form
                    method="post"
                    onSubmit={(e) => {
                      if (!confirm("Cancel Pro? The BrainBox watermark comes back and emails drop to the free limit.")) e.preventDefault();
                    }}
                  >
                    <input type="hidden" name="intent" value="cancel" />
                    <s-button type="submit" tone="critical" variant="tertiary" disabled={busy}>
                      Cancel Pro
                    </s-button>
                  </Form>
                )}
              </s-stack>
            </s-section>
          );
        })}
      </s-grid>
      <s-section>
        <s-paragraph>
          Billing is handled by Shopify and appears on your Shopify invoice. You can cancel anytime; the trial is
          free and you won’t be charged if you cancel before it ends.
        </s-paragraph>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
