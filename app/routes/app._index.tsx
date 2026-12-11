import type { ReactNode } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getRatingSummary } from "../models/reviews.server";
import { dayKey, getSettings } from "../models/shop.server";
import { syncPlan, testBillingFor } from "../lib/billing.server";
import { FREE_DAILY_EMAILS, PRO_ANNUAL_MONTHLY, PRO_TRIAL_DAYS, isPro } from "../lib/plans";
import { emailConfigured } from "../lib/email.server";
import { recentProductHandles } from "../lib/products.server";
import { timeAgo } from "../components/Stars";
import { Avatar, Card, Empty, Icon, StarIcon, Stars, Tile, useMounted, type IconName } from "../components/brand";
import { SetupChecklist, type SetupStep } from "../components/SetupChecklist";
import { useThemeStatus } from "../components/useThemeStatus";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  const shop = session.shop;
  const [{ plan }, settings, [productHandle]] = await Promise.all([
    testBillingFor(shop, admin).then((test) => syncPlan(shop, billing, test)),
    getSettings(shop),
    recentProductHandles(admin, 1),
  ]);

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const DAYS = 30;
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (DAYS - 1));

  const [totalReviews, summary, pending, unansweredQuestions, withPhotos, reviewsThisMonth, recent, requestsSent, requestsCompleted, lately] =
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
      db.review.findMany({ where: { shop, createdAt: { gte: since } }, select: { createdAt: true }, take: 20_000 }),
    ]);
  // Reviews per day for the last 30 days, oldest first.
  const daily = Array.from({ length: DAYS }, () => 0);
  for (const r of lately) {
    const i = Math.floor((r.createdAt.getTime() - since.getTime()) / 86_400_000);
    if (i >= 0 && i < DAYS) daily[i]++;
  }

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
    daily,
    last30: lately.length,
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
    emailsUsed: settings.emailMonthKey === dayKey() ? settings.emailsSentThisMonth : 0,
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

const STATUS: Record<string, [string, string]> = {
  published: ["published", "Published"],
  pending: ["pending", "Pending"],
  rejected: ["rejected", "Hidden"],
};

function Metric({ label, value, unit, hint, children }: { label: string; value: string; unit?: string; hint?: ReactNode; children?: ReactNode }) {
  return (
    <div className="bb-metric">
      <span className="bb-metric__label">{label}</span>
      <span className="bb-metric__value">
        {value}
        {unit && <small>{unit}</small>}
      </span>
      {hint && <span className="bb-metric__hint">{hint}</span>}
      {children}
    </div>
  );
}

function Attention({ to, icon, tone, title, sub, count }: { to: string; icon: IconName; tone: "warn" | "info" | "grey"; title: string; sub: string; count?: number }) {
  return (
    <Link to={to} className="bb-row">
      <Tile name={icon} tone={tone} />
      <span style={{ minWidth: 0 }}>
        <span className="bb-row__title">{title}</span>
        <span className="bb-row__sub" style={{ display: "block" }}>
          {sub}
        </span>
      </span>
      <span className="bb-row__end">
        {count ? <span className="bb-count">{count}</span> : null}
        <Icon name="chevron" size={16} />
      </span>
    </Link>
  );
}

export default function Dashboard() {
  const d = useLoaderData<typeof loader>();
  const mounted = useMounted();
  const theme = useThemeStatus();
  const pro = isPro(d.plan);
  const live = (handle: string) => Boolean(theme.active[handle]);
  const checking = theme.loading;
  const peak = Math.max(1, ...d.daily);
  const emailsFull = !pro && d.emailsUsed >= FREE_DAILY_EMAILS;

  const steps: SetupStep[] = [
    { id: "product", title: "Add your first product", desc: "The review blocks live on product pages, so your store needs at least one product.", href: d.links.addProduct, cta: "Add product", done: d.hasProducts },
    { id: "embed", title: "Turn on the BrainBox app embed", desc: "Adds star ratings to Google search results and the floating reviews tab. One switch in your theme editor.", href: d.links.enableEmbed, cta: "Open theme editor", done: live("brainbox-core"), checking },
    { id: "widget", title: "Add the reviews widget to product pages", desc: "The rating summary, photos and reviews, placed under each product.", href: d.links.addWidget, cta: "Add reviews widget", done: live("product-reviews"), checking },
    { id: "badge", title: "Add the star rating badge", desc: "Stars and review count under the product title, where shoppers decide.", href: d.links.addBadge, cta: "Add star badge", done: live("star-rating"), checking },
    { id: "reviews", title: "Bring in your first reviews", desc: "Switch from another app with a CSV, import from your supplier's AliExpress listing, or add one by hand.", href: "/app/import", cta: "Import reviews", done: d.totalReviews > 0 },
    { id: "qa", title: "Add Questions & answers", desc: "Shoppers ask on the product page, you answer once and everyone sees it.", href: d.links.addQa, cta: "Add Q&A block", done: live("questions"), checking, optional: true },
    { id: "carousel", title: "Show a reviews carousel on your homepage", desc: "Your best reviews where new visitors land.", href: d.links.addCarousel, cta: "Add carousel", done: live("reviews-carousel"), checking, optional: true },
    { id: "reward", title: "Reward photo and video reviews", desc: "Send a one-time discount code to customers who add a photo or video. Photo reviews sell.", href: "/app/settings#rewards", cta: "Set up rewards", done: d.rewardEnabled, optional: true },
  ];
  // Until there is a product, the theme steps cannot work; show only what can be done now.
  const visible = d.hasProducts ? steps : steps.filter((s) => ["product", "reviews", "reward"].includes(s.id));
  const photoShare = d.totalReviews ? Math.round((d.withPhotos / d.totalReviews) * 100) : 0;

  return (
    <s-page heading="Home" inlineSize="large">
      <s-button slot="primary-action" href="/app/reviews">
        View reviews
      </s-button>
      <s-button slot="secondary-actions" href="/app/import">
        Import reviews
      </s-button>
      <s-button slot="secondary-actions" href="/app/reviews/new">
        Add a review
      </s-button>

      <div className="bb-page">
        <section className="bb-card bb-card--flush bb-fade">
          <div className="bb-metrics">
            <Metric label="Reviews · last 30 days" value={String(d.last30)} hint={`${d.summary.count} published in total`}>
              <div className="bb-spark" aria-hidden="true">
                {d.daily.map((n, i) => (
                  <i key={i} style={{ height: mounted ? `${Math.max(8, (n / peak) * 100)}%` : "8%" }} />
                ))}
              </div>
            </Metric>
            <Metric label="Average rating" value={d.summary.count ? d.summary.average.toFixed(1) : "–"} unit={d.summary.count ? "/ 5" : undefined}>
              <Stars rating={d.summary.average || 0} />
            </Metric>
            <Metric label="Photo & video reviews" value={String(d.withPhotos)} hint={d.totalReviews ? `${photoShare}% of all reviews` : "None yet"} />
            <Metric label="Email to review rate" value={`${d.conversion}%`} hint={`${d.requestsSent.toLocaleString()} request emails sent`} />
          </div>
        </section>

        <div className="bb-layout">
          <div className="bb-col">
            {(d.pending > 0 || d.unansweredQuestions > 0 || !d.emailReady || emailsFull) && (
              <Card flush title="Needs your attention" className="bb-fade">
                <div className="bb-rows">
                  {d.pending > 0 && (
                    <Attention
                      to="/app/reviews?status=pending"
                      icon="star"
                      tone="warn"
                      title={`${d.pending} review${d.pending === 1 ? "" : "s"} waiting for approval`}
                      sub="Publish, reply or hide them before they show on your store."
                      count={d.pending}
                    />
                  )}
                  {d.unansweredQuestions > 0 && (
                    <Attention
                      to="/app/questions"
                      icon="question"
                      tone="info"
                      title={`${d.unansweredQuestions} question${d.unansweredQuestions === 1 ? "" : "s"} from shoppers`}
                      sub="Answers show on the product page for every visitor."
                      count={d.unansweredQuestions}
                    />
                  )}
                  {emailsFull && (
                    <Attention to="/app/plans" icon="mail" tone="grey" title={`Today's ${FREE_DAILY_EMAILS} free review emails are used`} sub="The rest go out tomorrow. Pro has no daily limit." />
                  )}
                  {!d.emailReady && (
                    <Attention to="/app/requests" icon="mail" tone="grey" title="Review emails are in test mode" sub="Emails are logged, not delivered, until sending is configured on the server." />
                  )}
                </div>
              </Card>
            )}

            <SetupChecklist steps={visible} checking={checking} onRefresh={theme.refresh} />

            <Card
              flush
              title="Latest reviews"
              className="bb-fade"
              action={
                <Link to="/app/reviews" className="bb-link">
                  View all
                </Link>
              }
            >
              {d.recent.length === 0 ? (
                <Empty icon="chat" title="No reviews yet">
                  <p>Import the reviews you already have, or let the automatic emails collect new ones.</p>
                  <s-button href="/app/import">Import reviews</s-button>
                </Empty>
              ) : (
                <div className="bb-rows">
                  {d.recent.map((r) => (
                    <Link key={r.id} to={`/app/reviews/${r.id}`} className="bb-review">
                      <Avatar name={r.author} />
                      <div style={{ minWidth: 0 }}>
                        <div className="bb-review__top">
                          <span className="bb-review__name">{r.author}</span>
                          <Stars rating={r.rating} />
                          <span className="bb-review__time">{timeAgo(r.createdAt)}</span>
                        </div>
                        <div className="bb-review__text">
                          {r.title && <b>{r.title}. </b>}
                          {r.body || (r.title ? "" : "(no text)")}
                        </div>
                        <div className="bb-review__meta">{r.product}</div>
                      </div>
                      <span className={`bb-pill bb-pill--${STATUS[r.status]?.[0] ?? "plain"}`}>{STATUS[r.status]?.[1] ?? r.status}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="bb-col">
            <Card title="Rating breakdown" className="bb-fade">
              <div className="bb-score">
                <span className="bb-score__num">{d.summary.count ? d.summary.average.toFixed(1) : "–"}</span>
                <div>
                  <Stars rating={d.summary.average || 0} size="lg" />
                  <div className="bb-score__meta">{d.summary.count ? `${d.summary.count.toLocaleString()} published reviews` : "Fills in as reviews arrive"}</div>
                </div>
              </div>
              <div className="bb-bars">
                {[5, 4, 3, 2, 1].map((n) => {
                  const count = d.summary.distribution[n] ?? 0;
                  const pct = d.summary.count ? Math.round((count / d.summary.count) * 100) : 0;
                  return (
                    <div key={n} className="bb-bar">
                      <span>{n}</span>
                      <StarIcon />
                      <div className="bb-bar__track">
                        <div className="bb-bar__fill" style={{ width: mounted ? `${pct}%` : 0 }} />
                      </div>
                      <span className="bb-bar__count">{count}</span>
                    </div>
                  );
                })}
              </div>
            </Card>

            {pro ? (
              <Card title="BrainBox Pro" action={<span className="bb-pill bb-pill--on">Active</span>} className="bb-fade">
                <p className="bb-note">Unlimited emails, Google Shopping stars, integrations and no watermark.</p>
                <hr className="bb-divider" />
                <div className="bb-meter-label">
                  <span>Review emails today</span>
                  <span>
                    <b className="bb-num">{d.emailsUsed}</b> · unlimited
                  </span>
                </div>
              </Card>
            ) : (
              <div className="bb-upgrade bb-fade">
                <div className="bb-upgrade__eyebrow">BrainBox Pro</div>
                <h2 className="bb-upgrade__title">Turn reviews into sales</h2>
                <div className="bb-upgrade__price">
                  From <b>${PRO_ANNUAL_MONTHLY}</b>/month · {PRO_TRIAL_DAYS} days free
                </div>
                <ul>
                  <li>
                    <Icon name="check" /> Star ratings in Google Shopping
                  </li>
                  <li>
                    <Icon name="check" /> Unlimited review request emails
                  </li>
                  <li>
                    <Icon name="check" /> Klaviyo, Flow, product groups, custom questions
                  </li>
                  <li>
                    <Icon name="check" /> No BrainBox watermark
                  </li>
                </ul>
                <Link to="/app/plans" className="bb-cta">
                  Start free trial <Icon name="arrow" size={16} />
                </Link>
              </div>
            )}

            {!pro && (
              <Card title="Usage today" className="bb-fade">
                <div className="bb-meter-label">
                  <span>Review request emails</span>
                  <span>
                    <b className="bb-num">{d.emailsUsed}</b> of {FREE_DAILY_EMAILS}
                  </span>
                </div>
                <div className={`bb-meter${emailsFull ? " bb-meter--full" : ""}`}>
                  <i style={{ width: mounted ? `${Math.min(100, (d.emailsUsed / FREE_DAILY_EMAILS) * 100)}%` : 0 }} />
                </div>
                <p className="bb-note" style={{ marginTop: 8 }}>
                  Resets at midnight UTC. Extra emails wait for the next day.
                </p>
              </Card>
            )}

            <Card title="Need a hand?" className="bb-fade">
              <p className="bb-note" style={{ marginBottom: 10 }}>
                Switching apps, setting up your theme or anything else: we usually reply within a day.
              </p>
              <a className="bb-link" href="mailto:hamza@brainboxecomlab.com">
                <Icon name="mail" size={15} /> hamza@brainboxecomlab.com
              </a>
            </Card>
          </div>
        </div>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
