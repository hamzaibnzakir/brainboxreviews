import crypto from "node:crypto";
import { useEffect } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getSettings } from "../models/shop.server";
import { clean } from "../lib/moderation";
import { feedReviewCount, feedUrl, newFeedToken } from "../lib/google-feed.server";
import {
  KLAVIYO_REQUEST_METRIC,
  KLAVIYO_REVIEW_METRIC,
  checkKlaviyoKey,
  postWebhook,
  validateWebhookUrl,
} from "../lib/integrations.server";
import { ExternalLink, Icon, Tile, type IconName } from "../components/brand";
import { PRO_REQUIRED, ProChip, ProUpsell } from "../components/pro";
import { isPro, type ProFeature } from "../lib/plans";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const s = await getSettings(session.shop);
  return {
    pro: isPro(s.plan),
    metrics: { review: KLAVIYO_REVIEW_METRIC, request: KLAVIYO_REQUEST_METRIC },
    feed: s.feedToken ? { url: feedUrl(s.feedToken), reviews: await feedReviewCount(session.shop) } : null,
    klaviyo: { connected: Boolean(s.klaviyoKey), hint: s.klaviyoKey ? s.klaviyoKey.slice(-4) : "", channel: s.requestChannel },
    webhook: { url: s.webhookUrl ?? "", secret: s.webhookSecret ?? "" },
    storeHandle: session.shop.replace(".myshopify.com", ""),
  };
};

type Result = { ok: boolean; message: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<Result> => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const update = (data: Parameters<typeof db.shopSettings.update>[0]["data"]) =>
    db.shopSettings.update({ where: { shop }, data });

  // Turning things off always works; setting them up needs Pro.
  const offIntents = ["feed-off", "klaviyo-disconnect"];
  if (!offIntents.includes(intent) && !isPro((await getSettings(shop)).plan)) return { ...PRO_REQUIRED };

  switch (intent) {
    case "feed-on":
    case "feed-reset":
      await update({ feedToken: newFeedToken() });
      return { ok: true, message: intent === "feed-on" ? "Google Shopping feed created" : "New feed URL created. Update it in Merchant Center." };
    case "feed-off":
      await update({ feedToken: null });
      return { ok: true, message: "Feed turned off" };

    case "klaviyo-connect": {
      const key = clean(form.get("klaviyoKey"), 200);
      if (!/^pk_[A-Za-z0-9]{20,}$/.test(key)) return { ok: false, message: "Paste a Klaviyo private API key (it starts with pk_)" };
      const problem = await checkKlaviyoKey(key);
      if (problem) return { ok: false, message: problem };
      await update({ klaviyoKey: key });
      return { ok: true, message: "Klaviyo connected" };
    }
    case "klaviyo-channel": {
      const channel = form.get("channel") === "klaviyo" ? "klaviyo" : "brainbox";
      await update({ requestChannel: channel });
      return { ok: true, message: channel === "klaviyo" ? "Review requests now go to Klaviyo" : "BrainBox sends review request emails again" };
    }
    case "klaviyo-disconnect":
      await update({ klaviyoKey: null, requestChannel: "brainbox" });
      return { ok: true, message: "Klaviyo disconnected" };

    case "webhook-save": {
      const url = clean(form.get("webhookUrl"), 500);
      if (!url) {
        await update({ webhookUrl: null });
        return { ok: true, message: "Webhook removed" };
      }
      const problem = await validateWebhookUrl(url);
      if (problem) return { ok: false, message: problem };
      const current = await getSettings(shop);
      await update({ webhookUrl: url, webhookSecret: current.webhookSecret ?? crypto.randomBytes(24).toString("hex") });
      return { ok: true, message: "Webhook saved" };
    }
    case "webhook-test": {
      const s = await getSettings(shop);
      if (!s.webhookUrl) return { ok: false, message: "Save a webhook URL first" };
      try {
        await postWebhook(s, "test", { message: "Hello from BrainBox Reviews", shop });
        return { ok: true, message: "Test sent. Your endpoint answered OK." };
      } catch (error) {
        return { ok: false, message: `Test failed: ${String((error as Error).message ?? error).slice(0, 160)}` };
      }
    }
  }
  return { ok: false, message: "Unknown action" };
};

function Hidden({ intent }: { intent: string }) {
  return <input type="hidden" name="intent" value={intent} />;
}

/** Where a new review goes the moment it comes in. Lines that carry something are lit. */
function Wires({ to }: { to: Array<{ id: string; icon: IconName; name: string; what: string; on: boolean }> }) {
  return (
    <section className="bb-card bb-wires" aria-label="Where new reviews go">
      <div className="bb-wires__from">
        <span aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <b>New review</b>
      </div>
      <ul>
        {to.map((t) => (
          <li key={t.id} className={t.on ? "is-on" : ""}>
            <a
              href={`#${t.id}`}
              onClick={(e) => {
                e.preventDefault();
                const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
                document.getElementById(t.id)?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
              }}
            >
              <Icon name={t.icon} size={18} />
              <span>
                <b>{t.name}</b>
                <small>{t.what}</small>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function IntegrationCard({
  id,
  icon,
  title,
  sub,
  status,
  locked,
  children,
}: {
  id: string;
  icon: IconName;
  title: string;
  sub: string;
  status: "on" | "off" | "info";
  /** Free plan: show an upgrade prompt instead of the setup. */
  locked?: ProFeature | false;
  children: React.ReactNode;
}) {
  return (
    <section className="bb-card" id={id}>
      <div className="bb-int__head">
        <Tile name={icon} size="lg" />
        <div>
          <h2 className="bb-card__title">{title}</h2>
          <p className="bb-card__sub">{sub}</p>
        </div>
        {locked ? (
          <ProChip />
        ) : (
          <span className={`bb-pill ${status === "on" ? "bb-pill--on" : status === "info" ? "bb-pill--info" : ""}`}>
            {status === "on" ? "Connected" : status === "info" ? "Ready" : "Off"}
          </span>
        )}
      </div>
      {locked ? <ProUpsell feature={locked} /> : <s-stack direction="block" gap="base">{children}</s-stack>}
    </section>
  );
}

export default function IntegrationsPage() {
  const d = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const nav = useNavigation();
  const busy = nav.state !== "idle";
  const shopify = useAppBridge();

  useEffect(() => {
    if (result?.message) shopify.toast.show(result.message, { isError: !result.ok });
  }, [result, shopify]);

  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    shopify.toast.show("Copied");
  };

  return (
    <s-page heading="Integrations" inlineSize="large">
      <div className="bb-page">
      <Wires
        to={[
          { id: "google", icon: "search", name: "Google Shopping", what: d.feed && d.pro ? `${d.feed.reviews.toLocaleString()} in the feed` : "Not set up", on: Boolean(d.feed && d.pro) },
          { id: "klaviyo", icon: "mail", name: "Klaviyo", what: d.klaviyo.connected && d.pro ? "Connected" : "Not set up", on: d.klaviyo.connected && d.pro },
          { id: "flow", icon: "bolt", name: "Shopify Flow", what: d.pro ? "Ready for your workflows" : "Not set up", on: d.pro },
          { id: "webhook", icon: "link", name: "Webhook", what: d.webhook.url && d.pro ? "Connected" : "Not set up", on: Boolean(d.webhook.url && d.pro) },
        ]}
      />
      <div className="bb-grid2">
        <IntegrationCard
          id="google"
          icon="search"
          title="Google Shopping reviews feed"
          sub="Star ratings on your Google Shopping ads and free listings."
          status={d.feed ? "on" : "off"}
          locked={!d.pro && "googleFeed"}
        >
          {d.feed ? (
            <div className="bb-col" style={{ gap: 10 }}>
              <div className="bb-copy">
                <code>{d.feed.url}</code>
                <s-button variant="tertiary" icon="clipboard" onClick={() => copy(d.feed!.url)}>
                  Copy
                </s-button>
              </div>
              <p className="bb-note">
                {d.feed.reviews} review{d.feed.reviews === 1 ? "" : "s"} in the feed. Google needs at least 50 to show stars. Marketplace
                imports are left out, as Google requires.
              </p>
              <ol className="bb-howto">
                <li>
                  In <ExternalLink href="https://merchants.google.com/">Google Merchant Center</ExternalLink>, open Growth &gt; Manage programs &gt; Product
                  ratings and sign up.
                </li>
                <li>Add a feed, choose &quot;Scheduled fetch&quot;, paste the URL above and pick a daily schedule.</li>
                <li>Google reviews the feed in a few days. The feed updates on its own.</li>
              </ol>
              <s-stack direction="inline" gap="small-200">
                <Form method="post">
                  <Hidden intent="feed-reset" />
                  <s-button type="submit" icon="refresh" disabled={busy}>
                    New URL
                  </s-button>
                </Form>
                <Form method="post">
                  <Hidden intent="feed-off" />
                  <s-button type="submit" variant="tertiary" disabled={busy}>
                    Turn off
                  </s-button>
                </Form>
              </s-stack>
            </div>
          ) : (
            <Form method="post">
              <Hidden intent="feed-on" />
              <s-button type="submit" variant="primary" disabled={busy}>
                Create feed URL
              </s-button>
            </Form>
          )}
        </IntegrationCard>

        <IntegrationCard
          id="klaviyo"
          icon="mail"
          title="Klaviyo"
          sub="Review events for segments and flows, or send review requests from Klaviyo."
          status={d.klaviyo.connected ? "on" : "off"}
          locked={!d.pro && "integrations"}
        >
          {d.klaviyo.connected ? (
            <div className="bb-col" style={{ gap: 10 }}>
              <p className="bb-note">
                Private key ending in <b>{d.klaviyo.hint}</b>. Every new review is sent to Klaviyo as the <b>{d.metrics.review}</b> event.
              </p>
              <Form method="post" className="bb-col" style={{ gap: 10 }}>
                <Hidden intent="klaviyo-channel" />
                <label className="bb-radio">
                  <input type="radio" name="channel" value="brainbox" defaultChecked={d.klaviyo.channel !== "klaviyo"} />
                  <span>
                    <b>BrainBox sends review request emails</b> (default)
                  </span>
                </label>
                <label className="bb-radio">
                  <input type="radio" name="channel" value="klaviyo" defaultChecked={d.klaviyo.channel === "klaviyo"} />
                  <span>
                    <b>My Klaviyo flow sends them.</b> BrainBox sends the <b>{d.metrics.request}</b> event with ready review links
                    (FirstReviewURL and Products). It doesn&apos;t count toward your daily BrainBox email limit.
                  </span>
                </label>
                <div>
                  <s-button type="submit" disabled={busy}>
                    Save
                  </s-button>
                </div>
              </Form>
              <Form method="post">
                <Hidden intent="klaviyo-disconnect" />
                <s-button type="submit" variant="tertiary" tone="critical" disabled={busy}>
                  Disconnect Klaviyo
                </s-button>
              </Form>
            </div>
          ) : (
            <Form method="post" className="bb-col" style={{ gap: 10 }}>
              <Hidden intent="klaviyo-connect" />
              <s-text-field
                label="Klaviyo private API key"
                name="klaviyoKey"
                placeholder="pk_..."
                details="Klaviyo > Settings > API keys > Create private key with Events (write) and Accounts (read)."
              />
              <s-button type="submit" variant="primary" disabled={busy}>
                Connect
              </s-button>
            </Form>
          )}
        </IntegrationCard>

        <IntegrationCard
          id="flow"
          icon="bolt"
          title="Shopify Flow"
          sub="Automate on new reviews: tag customers, alert your team, thank happy buyers."
          status="info"
          locked={!d.pro && "integrations"}
        >
          <p className="bb-note">
            In the Flow app, create a workflow and choose the trigger <b>BrainBox Reviews &gt; Review submitted</b>. It gives you the product,
            rating, review text, reviewer name and email, verified buyer and photo flags.
          </p>
          <div>
            <s-button href={`https://admin.shopify.com/store/${d.storeHandle}/apps/flow`} target="_blank" icon="external">
              Open Shopify Flow
            </s-button>
          </div>
        </IntegrationCard>

        <IntegrationCard
          id="webhook"
          icon="link"
          title="Webhook"
          sub="Zapier, Make, Google Sheets, Slack or your own system."
          status={d.webhook.url ? "on" : "off"}
          locked={!d.pro && "integrations"}
        >
          <Form method="post" className="bb-col" style={{ gap: 10 }}>
            <Hidden intent="webhook-save" />
            <s-text-field
              label="Endpoint URL (https)"
              name="webhookUrl"
              defaultValue={d.webhook.url}
              placeholder="https://hooks.zapier.com/..."
              details="BrainBox posts JSON for every new review (event review.submitted). Leave empty and save to remove."
            />
            <s-button type="submit" variant="primary" disabled={busy}>
              Save
            </s-button>
          </Form>
          {d.webhook.url && (
            <div className="bb-col" style={{ gap: 10, marginTop: 4 }}>
              <div className="bb-copy">
                <code>Signing secret: {d.webhook.secret}</code>
                <s-button variant="tertiary" icon="clipboard" onClick={() => copy(d.webhook.secret)}>
                  Copy
                </s-button>
              </div>
              <p className="bb-note">
                Each request has an <code>X-BrainBox-Signature</code> header: the HMAC-SHA256 of the body with this secret, in hex.
              </p>
              <Form method="post">
                <Hidden intent="webhook-test" />
                <s-button type="submit" disabled={busy}>
                  Send a test
                </s-button>
              </Form>
            </div>
          )}
        </IntegrationCard>
      </div>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
