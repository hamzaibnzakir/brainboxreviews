import { useEffect } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import {
  useFetcher,
  useLoaderData,
  useLocation,
  useNavigate,
} from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { sendRequestNow, type RequestProduct } from "../models/requests.server";
import { dayKey, getSettings } from "../models/shop.server";
import { FREE_DAILY_EMAILS, isPro } from "../lib/plans";
import { emailConfigured } from "../lib/email.server";
import { RequestBadge, formatDate, withParams } from "../components/ui";
import { Empty } from "../components/brand";
import { Stage } from "../components/Stage";

const PER_PAGE = 25;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "";
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const where = { shop, ...(status ? { status } : {}) };

  const [total, rows, grouped, settings, printed] = await Promise.all([
    db.reviewRequest.count({ where }),
    db.reviewRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    db.reviewRequest.groupBy({
      by: ["status"],
      where: { shop },
      _count: { _all: true },
    }),
    getSettings(shop),
    db.review.findMany({ where: { shop, status: "published" }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  const counts = Object.fromEntries(
    grouped.map((g) => [g.status, g._count._all]),
  ) as Record<string, number>;
  const sent =
    (counts.sent ?? 0) + (counts.reminded ?? 0) + (counts.completed ?? 0);

  return {
    status,
    page,
    pages: Math.max(1, Math.ceil(total / PER_PAGE)),
    counts,
    stats: {
      scheduled: counts.scheduled ?? 0,
      sent,
      reviewed: counts.completed ?? 0,
      rate: sent ? Math.round(((counts.completed ?? 0) / sent) * 100) : 0,
    },
    usage: {
      used:
        settings.emailMonthKey === dayKey() ? settings.emailsSentThisMonth : 0,
      limit: isPro(settings.plan) ? null : FREE_DAILY_EMAILS,
    },
    delayDays: settings.requestDelayDays,
    printed: printed.map((r) => ({ id: r.id, rating: r.rating, title: r.title, body: r.body.slice(0, 160), author: r.authorName })),
    enabled: settings.requestsEnabled,
    emailReady: emailConfigured(),
    requests: rows.map((r) => ({
      id: r.id,
      order: r.orderName || r.orderId,
      customer: r.customerName || r.customerEmail,
      email: r.customerEmail,
      products: (JSON.parse(r.productIds) as RequestProduct[])
        .map((p) => p.title)
        .join(", "),
      status: r.status,
      sendAt: r.sendAt.toISOString(),
      sentAt: r.sentAt?.toISOString() ?? null,
      error: r.lastError,
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const id = String(form.get("id"));
  const intent = String(form.get("intent"));
  if (intent === "cancel") {
    await db.reviewRequest.updateMany({
      where: {
        shop: session.shop,
        id,
        status: { in: ["scheduled", "sent", "failed", "skipped"] },
      },
      data: { status: "cancelled", remindAt: null },
    });
    return { ok: true, message: "Request cancelled" };
  }
  if (intent === "send") {
    const outcome = await sendRequestNow(session.shop, id);
    const messages: Record<string, string> = {
      sent: "Email sent",
      deferred: "Today's sending limit is reached; it will go out tomorrow",
      queued: `Today's ${FREE_DAILY_EMAILS} free emails are used. This one goes out tomorrow.`,
      skipped: "Skipped",
      completed: "The customer already reviewed everything in this order",
      failed: "Sending failed; see the error on the row",
      retry: "It didn't go through. We'll try again in a few minutes.",
      paused: "Our email service has a problem. It will be sent as soon as that is fixed.",
      cancelled: "Cancelled: the products no longer exist or emails are off",
      busy: "This email is already being sent",
      already_sent: "This email was already sent",
    };
    return { ok: outcome === "sent", message: messages[outcome] ?? outcome };
  }
  return { ok: false, message: "Unknown action" };
};

export default function RequestsPage() {
  const d = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const navigate = useNavigate();
  const location = useLocation();
  const go = (changes: Record<string, string | number | null>) =>
    navigate(`/app/requests${withParams(location.search, changes)}`);

  useEffect(() => {
    if (fetcher.data?.message)
      shopify.toast.show(fetcher.data.message, { isError: !fetcher.data.ok });
  }, [fetcher.data, shopify]);

  return (
    <s-page heading="Review requests" inlineSize="large">
      <s-button slot="primary-action" variant="primary" href="/app/settings#emails">
        Email settings
      </s-button>
      {!d.enabled && (
        <s-banner tone="warning" heading="Review request emails are turned off">
          New orders won’t get emails.{" "}
          <s-link href="/app/settings#emails">Turn them on</s-link>.
        </s-banner>
      )}
      {!d.emailReady && (
        <s-banner
          tone="info"
          heading="Email sending isn't configured on the server yet"
        >
          Emails are logged, not delivered, until BREVO_API_KEY and
          EMAIL_FROM_ADDRESS are set.
        </s-banner>
      )}
      {d.usage.limit !== null && d.usage.used >= d.usage.limit && (
        <s-banner
          tone="warning"
          heading={`You've used today's ${d.usage.limit} free emails`}
        >
          The rest go out tomorrow, nothing is lost.{" "}
          <s-link href="/app/plans">Upgrade to Pro</s-link> for unlimited
          emails.
        </s-banner>
      )}

      <div className="bb-page">
        <Stage
          scene="flow"
          floor
          className="bb-flow"
          reviews={d.printed}
          level={d.stats.sent ? Math.max(0.06, d.stats.rate / 100) : 0}
          flow={d.enabled ? Math.min(1, 0.3 + (d.stats.scheduled + d.stats.sent) / 150) : 0}
          label="How orders become reviews"
        >
          <div className="bb-flow__step">
            <div className="bb-flow__object" data-anchor="0" />
            <button type="button" className="bb-glass" data-glass="18" onClick={() => go({ status: "scheduled", page: null })}>
              <span className="bb-glass__label">Shipped, email waiting</span>
              <b className="bb-num">{d.stats.scheduled.toLocaleString()}</b>
              <span className="bb-glass__hint">
                Email goes out {d.delayDays} day{d.delayDays === 1 ? "" : "s"} after
              </span>
            </button>
          </div>
          <div className="bb-flow__step">
            <div className="bb-flow__object" data-anchor="1" />
            <button type="button" className="bb-glass" data-glass="18" onClick={() => go({ status: "sent", page: null })}>
              <span className="bb-glass__label">Emails sent</span>
              <b className="bb-num">{d.stats.sent.toLocaleString()}</b>
              <span className="bb-glass__hint">
                {d.usage.limit === null ? `${d.usage.used} today, no limit` : `${d.usage.used} of ${d.usage.limit} used today`}
              </span>
            </button>
          </div>
          <div className="bb-flow__step">
            <div className="bb-flow__object" data-anchor="2" />
            <button type="button" className="bb-glass" data-glass="18" onClick={() => go({ status: "completed", page: null })}>
              <span className="bb-glass__label">Became reviews</span>
              <b className="bb-num">{d.stats.reviewed.toLocaleString()}</b>
              <span className="bb-glass__hint">{d.stats.sent ? `${d.stats.rate}% of emails, and that fills the star` : "Your first one lights the star"}</span>
            </button>
          </div>
        </Stage>

        <s-section padding="none">
          <div className="bb-tabs" role="tablist">
            {[
              ["", "All"],
              ["scheduled", "Scheduled"],
              ["sent", "Sent"],
              ["completed", "Reviewed"],
              ["skipped", "Skipped"],
              ["failed", "Failed"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                className="bb-tab"
                aria-selected={d.status === key}
                onClick={() => go({ status: key, page: null })}
              >
                {label}
                {key && d.counts[key] ? (
                  <span className="bb-count">{d.counts[key]}</span>
                ) : null}
              </button>
            ))}
          </div>
          {d.requests.length === 0 ? (
            <Empty icon="mail" title="No review requests here">
              <p>
                One is scheduled automatically each time an order is fulfilled.
              </p>
            </Empty>
          ) : (
            <s-table
              paginate
              hasPreviousPage={d.page > 1}
              hasNextPage={d.page < d.pages}
              onPreviousPage={() => go({ page: d.page - 1 })}
              onNextPage={() => go({ page: d.page + 1 })}
            >
              <s-table-header-row>
                <s-table-header listSlot="primary">Order</s-table-header>
                <s-table-header>Customer</s-table-header>
                <s-table-header>Products</s-table-header>
                <s-table-header>Status</s-table-header>
                <s-table-header>Send date</s-table-header>
                <s-table-header>Actions</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {d.requests.map((r) => (
                  <s-table-row key={r.id}>
                    <s-table-cell>{r.order}</s-table-cell>
                    <s-table-cell>
                      <s-stack direction="block" gap="small-100">
                        <s-text>{r.customer}</s-text>
                        {r.error && <s-text tone="critical">{r.error}</s-text>}
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>{r.products}</s-table-cell>
                    <s-table-cell>
                      <RequestBadge status={r.status} />
                    </s-table-cell>
                    <s-table-cell>
                      {formatDate(r.sentAt ?? r.sendAt)}
                    </s-table-cell>
                    <s-table-cell>
                      <s-stack direction="inline" gap="small-100">
                        {["scheduled", "failed", "skipped"].includes(
                          r.status,
                        ) && (
                          <s-button
                            variant="tertiary"
                            disabled={fetcher.state !== "idle"}
                            onClick={() =>
                              fetcher.submit(
                                { intent: "send", id: r.id },
                                { method: "post" },
                              )
                            }
                          >
                            Send now
                          </s-button>
                        )}
                        {["scheduled", "sent", "failed", "skipped"].includes(
                          r.status,
                        ) && (
                          <s-button
                            variant="tertiary"
                            tone="critical"
                            disabled={fetcher.state !== "idle"}
                            onClick={() =>
                              fetcher.submit(
                                { intent: "cancel", id: r.id },
                                { method: "post" },
                              )
                            }
                          >
                            Cancel
                          </s-button>
                        )}
                      </s-stack>
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          )}
        </s-section>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) =>
  boundary.headers(headersArgs);
