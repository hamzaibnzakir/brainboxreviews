import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getRatingSummary } from "../models/reviews.server";
import { getSettings, monthKey } from "../models/shop.server";
import { syncPlan } from "../lib/billing.server";
import { FREE_MONTHLY_EMAILS, PRO_ANNUAL_MONTHLY, PRO_PRICE, PRO_TRIAL_DAYS, isPro } from "../lib/plans";
import { emailConfigured } from "../lib/email.server";
import { recentProductHandles } from "../lib/products.server";
import { formatDate } from "../components/Stars";
import {
  Avatar,
  Icon,
  Kpi,
  LogoMark,
  MockAddProduct,
  MockBadge,
  MockCarousel,
  MockImport,
  MockQa,
  MockReviews,
  MockReward,
  MockSearch,
  Stars,
  useMounted,
} from "../components/brand";
import { SetupChecklist, type SetupStep } from "../components/SetupChecklist";
import { useThemeStatus } from "../components/useThemeStatus";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  const shop = session.shop;
  const [{ plan }, settings, [productHandle]] = await Promise.all([
    syncPlan(shop, billing),
    getSettings(shop),
    recentProductHandles(admin, 1),
  ]);

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [totalReviews, summary, pending, unansweredQuestions, withPhotos, reviewsThisMonth, recent, requestsSent, requestsCompleted] =
    await Promise.all([
      db.review.count({ where: { shop } }),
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
    totalReviews,
    rewardEnabled: settings.rewardEnabled,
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
  const theme = useThemeStatus();
  const pro = isPro(d.plan);
  const emailPct = pro ? 100 : Math.min(100, (d.emailsUsed / FREE_MONTHLY_EMAILS) * 100);
  const live = (handle: string) => Boolean(theme.active[handle]);
  const checking = theme.loading;

  const steps: SetupStep[] = [
    {
      id: "product",
      title: "Add your first product",
      desc: "The review blocks live on product pages, so the store needs one product.",
      doneLabel: "Product added",
      href: d.links.addProduct,
      cta: "Open products",
      mock: <MockAddProduct />,
      done: d.hasProducts,
    },
    {
      id: "embed",
      title: "Turn on the app embed",
      desc: "Star ratings in Google results and the floating reviews tab.",
      doneLabel: "App embed on",
      href: d.links.enableEmbed,
      cta: "Open theme editor",
      mock: <MockSearch />,
      done: live("brainbox-core"),
      checking,
    },
    {
      id: "widget",
      title: "Add the reviews widget",
      desc: "Rating summary, photos and reviews under each product.",
      doneLabel: "Reviews widget",
      href: d.links.addWidget,
      cta: "Open theme editor",
      mock: <MockReviews />,
      done: live("product-reviews"),
      checking,
    },
    {
      id: "badge",
      title: "Add the star badge",
      desc: "Stars and review count under the product title.",
      doneLabel: "Star badge",
      href: d.links.addBadge,
      cta: "Open theme editor",
      mock: <MockBadge />,
      done: live("star-rating"),
      checking,
    },
    {
      id: "reviews",
      title: "Get your first reviews",
      desc: "Import from AliExpress, Amazon, Temu or a CSV, or add one by hand.",
      doneLabel: "First reviews in",
      href: "/app/import",
      cta: "Import reviews",
      mock: <MockImport />,
      done: d.totalReviews > 0,
    },
    {
      id: "qa",
      title: "Add Questions & answers",
      desc: "Shoppers ask, you answer, everyone sees it.",
      doneLabel: "Q&A",
      href: d.links.addQa,
      cta: "Open theme editor",
      mock: <MockQa />,
      done: live("questions"),
      checking,
      optional: true,
    },
    {
      id: "carousel",
      title: "Add a reviews carousel",
      desc: "Your best reviews on the homepage.",
      doneLabel: "Homepage carousel",
      href: d.links.addCarousel,
      cta: "Open theme editor",
      mock: <MockCarousel />,
      done: live("reviews-carousel"),
      checking,
      optional: true,
    },
    {
      id: "reward",
      title: "Reward photo reviews",
      desc: "Send a discount code to customers who add a photo or video.",
      doneLabel: "Review rewards",
      href: "/app/settings",
      cta: "Open settings",
      mock: <MockReward />,
      done: d.rewardEnabled,
      optional: true,
    },
  ];
  // Until there is a product, the theme steps cannot work; show only what can be done now.
  const visible = d.hasProducts ? steps : steps.filter((s) => ["product", "reviews", "reward"].includes(s.id));

  return (
    <s-page heading="BrainBox Reviews" inlineSize="large">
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
                  : "Finish the setup below, then import reviews or let the automatic emails collect them."}
              </p>
            </div>
          </div>
          <div className="bb-actions">
            <Link to="/app/import" className="bb-btn">
              <Icon name="upload" /> Import reviews
            </Link>
            <Link to="/app/reviews/new" className="bb-btn bb-btn--primary">
              <Icon name="star" /> Add a review
            </Link>
          </div>
        </div>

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

        <SetupChecklist steps={visible} checking={checking} onRefresh={theme.refresh} />

        <div className="bb-grid3">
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
                <p className="bb-card__sub">{pro ? "Watermark removed, unlimited emails." : "Every feature included."}</p>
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
                    <Icon name="check" /> Star ratings in Google Shopping
                  </li>
                  <li>
                    <Icon name="check" /> AI review summaries and reply drafts
                  </li>
                  <li>
                    <Icon name="check" /> Unlimited review request emails
                  </li>
                  <li>
                    <Icon name="check" /> ${PRO_PRICE}/month or ${PRO_ANNUAL_MONTHLY}/month yearly, first {PRO_TRIAL_DAYS} days free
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
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
