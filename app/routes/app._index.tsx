import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getRatingSummary } from "../models/reviews.server";
import { getSettings, monthKey } from "../models/shop.server";
import { syncPlan } from "../lib/billing.server";
import { PRO_PRICE, PRO_TRIAL_DAYS, isPro } from "../lib/plans";
import { emailConfigured } from "../lib/email.server";
import { Stars, formatDate } from "../components/Stars";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing } = await authenticate.admin(request);
  const shop = session.shop;
  const { plan } = await syncPlan(shop, billing);
  const settings = await getSettings(shop);

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const unansweredQuestions = await db.question.count({
    where: { shop, answer: null, status: { not: "rejected" } },
  });
  const [summary, pending, withPhotos, reviewsThisMonth, recent, requestsSent, requestsCompleted] =
    await Promise.all([
      getRatingSummary(shop),
      db.review.count({ where: { shop, status: "pending" } }),
      db.review.count({ where: { shop, media: { some: {} } } }),
      db.review.count({ where: { shop, createdAt: { gte: monthStart } } }),
      db.review.findMany({
        where: { shop },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      db.reviewRequest.count({
        where: { shop, sentAt: { not: null } },
      }),
      db.reviewRequest.count({ where: { shop, status: "completed", sentAt: { not: null } } }),
    ]);

  const apiKey = process.env.SHOPIFY_API_KEY ?? "";
  const store = shop.replace(".myshopify.com", "");
  const editor = `https://admin.shopify.com/store/${store}/themes/current/editor`;

  return {
    shop,
    plan,
    summary,
    pending,
    unansweredQuestions,
    withPhotos,
    reviewsThisMonth,
    recent: recent.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body.slice(0, 140),
      author: r.authorName,
      product: r.productTitle,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    })),
    requestsSent,
    conversion: requestsSent ? Math.round((requestsCompleted / requestsSent) * 100) : 0,
    emailsUsed: settings.emailMonthKey === monthKey() ? settings.emailsSentThisMonth : 0,
    emailReady: emailConfigured(),
    links: {
      addWidget: `${editor}?template=product&addAppBlockId=${apiKey}/product-reviews&target=mainSection`,
      addBadge: `${editor}?template=product&addAppBlockId=${apiKey}/star-rating&target=mainSection`,
      addCarousel: `${editor}?template=index&addAppBlockId=${apiKey}/reviews-carousel&target=newAppsSection`,
      addQa: `${editor}?template=product&addAppBlockId=${apiKey}/questions&target=mainSection`,
      enableEmbed: `${editor}?context=apps&activateAppId=${apiKey}/brainbox-core`,
    },
  };
};

const STATUS_TONE = { published: "success", pending: "warning", rejected: "critical" } as const;

export default function Dashboard() {
  const d = useLoaderData<typeof loader>();

  return (
    <s-page heading="BrainBox Reviews">
      <s-button slot="primary-action" href="/app/reviews">
        Manage reviews
      </s-button>

      {d.pending > 0 && (
        <s-banner tone="warning" heading={`${d.pending} review${d.pending === 1 ? "" : "s"} waiting for approval`}>
          <s-link href="/app/reviews?status=pending">Review them now</s-link>
        </s-banner>
      )}

      {d.unansweredQuestions > 0 && (
        <s-banner tone="info" heading={`${d.unansweredQuestions} customer question${d.unansweredQuestions === 1 ? "" : "s"} waiting for an answer`}>
          <s-link href="/app/questions">Answer them</s-link>
        </s-banner>
      )}

      {!d.emailReady && (
        <s-banner tone="info" heading="Review request emails are in test mode">
          Emails are logged, not sent, until BREVO_API_KEY and EMAIL_FROM_ADDRESS are set on the server.
        </s-banner>
      )}

      <s-section heading="Overview">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(160px, 1fr))" gap="base">
          <Stat label="Average rating" value={d.summary.count ? `${d.summary.average} / 5` : "No reviews yet"}>
            {d.summary.count > 0 && <Stars rating={d.summary.average} />}
          </Stat>
          <Stat label="Published reviews" value={String(d.summary.count)} />
          <Stat label="New this month" value={String(d.reviewsThisMonth)} />
          <Stat label="Reviews with photos" value={String(d.withPhotos)} />
          <Stat label="Request emails sent" value={String(d.requestsSent)} />
          <Stat label="Email to review rate" value={`${d.conversion}%`} />
        </s-grid>
      </s-section>

      <s-section heading="Rating breakdown">
        <s-stack direction="block" gap="small-200">
          {[5, 4, 3, 2, 1].map((n) => {
            const count = d.summary.distribution[n] ?? 0;
            const pct = d.summary.count ? Math.round((count / d.summary.count) * 100) : 0;
            return (
              <s-stack key={n} direction="inline" gap="base" alignItems="center">
                <s-text>{n} ★</s-text>
                <div style={{ flex: 1, minWidth: 120, height: 8, background: "#e3e3e3", borderRadius: 4 }}>
                  <div style={{ width: `${pct}%`, height: 8, background: "#FFB400", borderRadius: 4 }} />
                </div>
                <s-text color="subdued">{count}</s-text>
              </s-stack>
            );
          })}
        </s-stack>
      </s-section>

      <s-section heading="Latest reviews">
        {d.recent.length === 0 ? (
          <s-paragraph>
            No reviews yet. Add the reviews widget to your product page, or import reviews you already have.
          </s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Review</s-table-header>
              <s-table-header>Product</s-table-header>
              <s-table-header>Rating</s-table-header>
              <s-table-header>Status</s-table-header>
              <s-table-header>Date</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {d.recent.map((r) => (
                <s-table-row key={r.id}>
                  <s-table-cell>
                    <s-link href={`/app/reviews/${r.id}`}>{r.title || r.body || "(no text)"}</s-link>
                    <s-text color="subdued"> by {r.author}</s-text>
                  </s-table-cell>
                  <s-table-cell>{r.product}</s-table-cell>
                  <s-table-cell><Stars rating={r.rating} /></s-table-cell>
                  <s-table-cell>
                    <s-badge tone={STATUS_TONE[r.status as keyof typeof STATUS_TONE]}>{r.status}</s-badge>
                  </s-table-cell>
                  <s-table-cell>{formatDate(r.createdAt)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>

      <s-section slot="aside" heading="Set up your store">
        <s-ordered-list>
          <s-list-item>
            <s-link href={d.links.enableEmbed} target="_top">Turn on the BrainBox app embed</s-link> (SEO rich snippets and floating reviews tab)
          </s-list-item>
          <s-list-item>
            <s-link href={d.links.addWidget} target="_top">Add the reviews widget</s-link> to product pages
          </s-list-item>
          <s-list-item>
            <s-link href={d.links.addBadge} target="_top">Add the star rating badge</s-link> under the product title
          </s-list-item>
          <s-list-item>
            <s-link href={d.links.addCarousel} target="_top">Add a reviews carousel</s-link> to the homepage
          </s-list-item>
          <s-list-item>
            <s-link href={d.links.addQa} target="_top">Add Questions &amp; answers</s-link> to product pages
          </s-list-item>
          <s-list-item>
            <s-link href="/app/import">Import reviews</s-link> from AliExpress, Amazon, Temu or a CSV file
          </s-list-item>
          <s-list-item>
            <s-link href="/app/settings">Adjust emails, rewards and moderation</s-link>
          </s-list-item>
        </s-ordered-list>
      </s-section>

      <s-section slot="aside" heading="Your plan">
        <s-paragraph>
          <s-badge tone={isPro(d.plan) ? "success" : "info"}>{isPro(d.plan) ? "Pro" : "Free"}</s-badge>
        </s-paragraph>
        <s-paragraph>
          Request emails sent this month: {d.emailsUsed} (unlimited on every plan)
        </s-paragraph>
        {isPro(d.plan) ? (
          <s-paragraph>The BrainBox watermark is removed from your widgets and emails.</s-paragraph>
        ) : (
          <>
            <s-paragraph>
              Every feature is free. Your widgets and emails show a small &quot;Powered by
              BrainBox Reviews&quot; watermark. Remove it for ${PRO_PRICE}/month.
            </s-paragraph>
            <s-button href="/app/plans" variant="primary">
              Remove watermark, free for {PRO_TRIAL_DAYS} days
            </s-button>
          </>
        )}
      </s-section>
    </s-page>
  );
}

function Stat({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <s-box padding="base" borderWidth="base" borderRadius="base">
      <s-stack direction="block" gap="small-200">
        <s-text color="subdued">{label}</s-text>
        <s-heading>{value}</s-heading>
        {children}
      </s-stack>
    </s-box>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
