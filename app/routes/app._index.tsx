import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getRatingSummary } from "../models/reviews.server";
import { getSettings, monthKey } from "../models/shop.server";
import { syncPlan } from "../lib/billing.server";
import { FREE_MONTHLY_EMAILS, PRO_PRICE, PRO_TRIAL_DAYS, isPro } from "../lib/plans";
import { emailConfigured } from "../lib/email.server";
import { formatDate } from "../components/Stars";
import {
  Avatar,
  ExternalLink,
  Icon,
  Kpi,
  LogoMark,
  MockAddProduct,
  MockBadge,
  MockCarousel,
  MockQa,
  MockReviews,
  MockSearch,
  Stars,
  useMounted,
} from "../components/brand";

async function firstProductHandle(admin: Awaited<ReturnType<typeof authenticate.admin>>["admin"]) {
  try {
    const res = await admin.graphql(
      `#graphql
      query BrainBoxFirstProduct {
        products(first: 1, query: "status:active", sortKey: UPDATED_AT, reverse: true) { nodes { handle } }
      }`,
    );
    const json = await res.json();
    return (json.data?.products?.nodes?.[0]?.handle as string | undefined) ?? null;
  } catch {
    return null;
  }
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  const shop = session.shop;
  const [{ plan }, settings, productHandle] = await Promise.all([
    syncPlan(shop, billing),
    getSettings(shop),
    firstProductHandle(admin),
  ]);

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [summary, pending, unansweredQuestions, withPhotos, reviewsThisMonth, recent, requestsSent, requestsCompleted] =
    await Promise.all([
      getRatingSummary(shop),
      db.review.count({ where: { shop, status: "pending" } }),
      db.question.count({ where: { shop, answer: null, status: { not: "rejected" } } }),
      db.review.count({ where: { shop, media: { some: {} } } }),
      db.review.count({ where: { shop, createdAt: { gte: monthStart } } }),
      db.review.findMany({ where: { shop }, orderBy: { createdAt: "desc" }, take: 5 }),
      db.reviewRequest.count({ where: { shop, sentAt: { not: null } } }),
      db.reviewRequest.count({ where: { shop, status: "completed", sentAt: { not: null } } }),
    ]);

  const apiKey = process.env.SHOPIFY_API_KEY ?? "";
  const store = shop.replace(".myshopify.com", "");
  const editor = `https://${shop}/admin/themes/current/editor`;
  // The theme editor can only open the product template when the store has a product to preview.
  // previewPath makes it open on that real product instead of guessing.
  const preview = productHandle ? `&previewPath=${encodeURIComponent(`/products/${productHandle}`)}` : "";

  return {
    plan,
    summary,
    pending,
    unansweredQuestions,
    withPhotos,
    reviewsThisMonth,
    hasProducts: Boolean(productHandle),
    recent: recent.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body.slice(0, 160),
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
      addProduct: `https://admin.shopify.com/store/${store}/products/new`,
      enableEmbed: `${editor}?context=apps&template=product${preview}&activateAppId=${apiKey}/brainbox-core`,
      addWidget: `${editor}?template=product${preview}&addAppBlockId=${apiKey}/product-reviews&target=newAppsSection`,
      addBadge: `${editor}?template=product${preview}&addAppBlockId=${apiKey}/star-rating&target=mainSection`,
      addQa: `${editor}?template=product${preview}&addAppBlockId=${apiKey}/questions&target=newAppsSection`,
      addCarousel: `${editor}?template=index&addAppBlockId=${apiKey}/reviews-carousel&target=newAppsSection`,
    },
  };
};

const STATUS_LABEL: Record<string, string> = { published: "Published", pending: "Pending", rejected: "Hidden" };

export default function Dashboard() {
  const d = useLoaderData<typeof loader>();
  const mounted = useMounted();
  const pro = isPro(d.plan);
  const emailPct = pro ? 100 : Math.min(100, (d.emailsUsed / FREE_MONTHLY_EMAILS) * 100);

  const productSteps = [
    { href: d.links.enableEmbed, title: "Turn on the app embed", desc: "Star ratings in Google results and the floating reviews tab.", mock: <MockSearch /> },
    { href: d.links.addWidget, title: "Add the reviews widget", desc: "Rating summary, photos and reviews under each product.", mock: <MockReviews /> },
    { href: d.links.addBadge, title: "Add the star badge", desc: "Stars and review count under the product title.", mock: <MockBadge /> },
    { href: d.links.addQa, title: "Add Questions & answers", desc: "Shoppers ask, you answer, everyone sees it.", mock: <MockQa /> },
  ];
  const steps = d.hasProducts
    ? productSteps
    : [
        {
          href: d.links.addProduct,
          title: "Add your first product",
          desc: "The theme editor needs a product to place the review blocks on.",
          mock: <MockAddProduct />,
        },
      ];
  steps.push({ href: d.links.addCarousel, title: "Add a reviews carousel", desc: "Your best reviews on the homepage.", mock: <MockCarousel /> });

  return (
    <s-page heading="BrainBox Reviews">
      <s-button slot="primary-action" href="/app/reviews">
        Manage reviews
      </s-button>

      <div className="bb-stack">
        <div className="bb-header bb-fade">
          <div className="bb-header__main">
            <LogoMark size={44} />
            <div>
              <div className="bb-eyebrow">{pro ? "Pro plan" : "Free plan · all features included"}</div>
              <h1 className="bb-title">
                Reviews <em>overview</em>
              </h1>
              <p className="bb-sub">
                {d.summary.count
                  ? `${d.summary.count} published review${d.summary.count === 1 ? "" : "s"}, ${d.reviewsThisMonth} new this month.`
                  : "Place the widgets on your store, then import reviews or let the automatic emails collect them."}
              </p>
            </div>
          </div>
          <div className="bb-actions">
            <Link to="/app/import" className="bb-btn">
              <Icon name="upload" /> Import reviews
            </Link>
            {d.hasProducts ? (
              <ExternalLink href={d.links.addWidget} className="bb-btn bb-btn--primary">
                Add widget to product page <Icon name="external" />
              </ExternalLink>
            ) : (
              <ExternalLink href={d.links.addProduct} className="bb-btn bb-btn--primary">
                Add a product first <Icon name="external" />
              </ExternalLink>
            )}
          </div>
        </div>

        {!d.hasProducts && (
          <s-banner tone="warning" heading="Your store has no active products yet">
            The review widgets live on product pages, so the theme editor can only place them once a product exists.
            Add a product, then come back here.
          </s-banner>
        )}
        {d.pending > 0 && (
          <s-banner tone="warning" heading={`${d.pending} review${d.pending === 1 ? "" : "s"} waiting for approval`}>
            <s-link href="/app/reviews?status=pending">Review them now</s-link>
          </s-banner>
        )}
        {d.unansweredQuestions > 0 && (
          <s-banner
            tone="info"
            heading={`${d.unansweredQuestions} customer question${d.unansweredQuestions === 1 ? "" : "s"} waiting for an answer`}
          >
            <s-link href="/app/questions">Answer them</s-link>
          </s-banner>
        )}
        {!d.emailReady && (
          <s-banner tone="info" heading="Review request emails are in test mode">
            Emails are logged, not sent, until the email service is configured on the server.
          </s-banner>
        )}

        <div className="bb-kpis bb-fade">
          <Kpi icon="star" label="Average rating" value={d.summary.count ? d.summary.average.toFixed(1) : "–"} hint={d.summary.count ? "out of 5" : "No ratings yet"} />
          <Kpi icon="chat" label="Published reviews" value={String(d.summary.count)} hint={`${d.reviewsThisMonth} this month`} />
          <Kpi icon="camera" label="With photos" value={String(d.withPhotos)} hint="Photo and video reviews" />
          <Kpi icon="mail" tone="blue" label="Request emails sent" value={String(d.requestsSent)} hint="All time" />
          <Kpi icon="trend" label="Email to review rate" value={`${d.conversion}%`} hint="Emails that got a review" />
        </div>

        <div className="bb-two">
          <div className="bb-stack">
            <section className="bb-card bb-fade">
              <div className="bb-card__head">
                <div>
                  <h2 className="bb-card__title">Set up your storefront</h2>
                  <p className="bb-card__sub">
                    {d.hasProducts
                      ? "Each step opens your theme editor in a new tab with the block in place. Click Save there."
                      : "Start by adding a product. The other steps appear once it exists."}
                  </p>
                </div>
              </div>
              <div className="bb-steps">
                {steps.map((s, i) => (
                  <ExternalLink key={s.title} href={s.href} className="bb-step">
                    <div className="bb-step__shot">{s.mock}</div>
                    <div className="bb-step__body">
                      <div className="bb-step__row">
                        <span className="bb-step__num">{i + 1}</span>
                        <span className="bb-step__title">{s.title}</span>
                      </div>
                      <div className="bb-step__desc">{s.desc}</div>
                      <span className="bb-step__cta">
                        {s.href === d.links.addProduct ? "Open products" : "Open theme editor"} <Icon name="external" />
                      </span>
                    </div>
                  </ExternalLink>
                ))}
              </div>
            </section>

            <section className="bb-card bb-fade">
              <div className="bb-card__head">
                <div>
                  <h2 className="bb-card__title">Latest reviews</h2>
                  <p className="bb-card__sub">The five most recent reviews across your store.</p>
                </div>
                <Link to="/app/reviews" className="bb-link">
                  View all <Icon name="arrow" size={14} />
                </Link>
              </div>
              {d.recent.length === 0 ? (
                <div className="bb-empty">
                  <span className="bb-emblem">
                    <Icon name="chat" />
                  </span>
                  <p>No reviews yet. Import the reviews you already have, or add one by hand.</p>
                  <Link to="/app/import" className="bb-btn">
                    <Icon name="upload" /> Import reviews
                  </Link>
                </div>
              ) : (
                <div className="bb-list">
                  {d.recent.map((r) => (
                    <Link key={r.id} to={`/app/reviews/${r.id}`} className="bb-item">
                      <Avatar name={r.author} />
                      <div style={{ minWidth: 0 }}>
                        <div className="bb-item__top">
                          <span className="bb-item__name">{r.author}</span>
                          <Stars rating={r.rating} />
                        </div>
                        <div className="bb-item__text">{r.title || r.body || "(no text)"}</div>
                        <div className="bb-item__meta">
                          {r.product} · {formatDate(r.createdAt)}
                        </div>
                      </div>
                      <span className={`bb-chip bb-chip--${r.status}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="bb-stack">
            <section className="bb-card bb-fade">
              <div className="bb-card__head">
                <h2 className="bb-card__title">Rating breakdown</h2>
              </div>
              <div className="bb-rating">
                <div className="bb-rating__avg">{d.summary.count ? d.summary.average.toFixed(1) : "–"}</div>
                <div>
                  <Stars rating={d.summary.average || 0} size="lg" />
                  <div className="bb-rating__meta">
                    {d.summary.count ? `Based on ${d.summary.count} published reviews` : "Fills in as reviews arrive"}
                  </div>
                </div>
              </div>
              <div className="bb-bars">
                {[5, 4, 3, 2, 1].map((n) => {
                  const count = d.summary.distribution[n] ?? 0;
                  const pct = d.summary.count ? Math.round((count / d.summary.count) * 100) : 0;
                  return (
                    <div key={n} className="bb-bar">
                      <span>{n} ★</span>
                      <div className="bb-bar__track">
                        <div className="bb-bar__fill" style={{ width: mounted ? `${pct}%` : 0 }} />
                      </div>
                      <span className="bb-bar__count">{count}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bb-card bb-plan bb-fade">
              <div className="bb-card__head">
                <div>
                  <h2 className="bb-card__title">{pro ? "BrainBox Pro" : "Free plan"}</h2>
                  <p className="bb-card__sub">
                    {pro ? "Watermark removed, unlimited emails." : "Every feature included."}
                  </p>
                </div>
                <span className={`bb-chip ${pro ? "bb-chip--published" : "bb-chip--blue"}`}>{pro ? "Active" : "Current"}</span>
              </div>
              <div className="bb-meter-label">
                <span>Request emails this month</span>
                <span>
                  <b>{d.emailsUsed}</b>
                  {pro ? " · unlimited" : ` of ${FREE_MONTHLY_EMAILS}`}
                </span>
              </div>
              <div className="bb-meter">
                <i style={{ width: mounted ? `${emailPct}%` : 0 }} />
              </div>
              {!pro && (
                <>
                  <ul className="bb-checks" style={{ margin: "14px 0 16px" }}>
                    <li>
                      <Icon name="check" /> Remove the &quot;Powered by BrainBox&quot; watermark
                    </li>
                    <li>
                      <Icon name="check" /> Unlimited review request emails
                    </li>
                    <li>
                      <Icon name="check" /> ${PRO_PRICE}/month, first {PRO_TRIAL_DAYS} days free
                    </li>
                  </ul>
                  <Link to="/app/plans" className="bb-btn bb-btn--primary bb-btn--block">
                    Start free trial <Icon name="arrow" />
                  </Link>
                </>
              )}
            </section>
          </div>
        </div>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
