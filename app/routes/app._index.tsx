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
import { Aurora, Avatar, ExternalLink, StarText, StatCard, useMounted } from "../components/brand";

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
  // Documented deep-link form. The admin.shopify.com "themes/current" redirect drops the query string,
  // which sent merchants to the homepage and made the product-only blocks fail to add.
  const editor = `https://${shop}/admin/themes/current/editor`;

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
      enableEmbed: `${editor}?context=apps&template=product&activateAppId=${apiKey}/brainbox-core`,
      addWidget: `${editor}?template=product&addAppBlockId=${apiKey}/product-reviews&target=newAppsSection`,
      addBadge: `${editor}?template=product&addAppBlockId=${apiKey}/star-rating&target=mainSection`,
      addQa: `${editor}?template=product&addAppBlockId=${apiKey}/questions&target=newAppsSection`,
      addCarousel: `${editor}?template=index&addAppBlockId=${apiKey}/reviews-carousel&target=newAppsSection`,
    },
  };
};

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

const STATUS_LABEL: Record<string, string> = { published: "Published", pending: "Pending", rejected: "Hidden" };

export default function Dashboard() {
  const d = useLoaderData<typeof loader>();
  const mounted = useMounted();
  const pro = isPro(d.plan);
  const ratingPct = d.summary.count ? (d.summary.average / 5) * 100 : 0;
  const emailPct = pro ? 100 : Math.min(100, (d.emailsUsed / FREE_MONTHLY_EMAILS) * 100);

  const steps = [
    { href: d.links.enableEmbed, title: "Turn on the app embed", desc: "Google star snippets and the floating reviews tab." },
    { href: d.links.addWidget, title: "Add the reviews widget", desc: "Full reviews section with photos on product pages." },
    { href: d.links.addBadge, title: "Add the star badge", desc: "Stars and review count under the product title." },
    { href: d.links.addQa, title: "Add Questions & answers", desc: "Let shoppers ask, you answer, everyone sees it." },
    { href: d.links.addCarousel, title: "Add a reviews carousel", desc: "Social proof on your homepage." },
  ];

  return (
    <s-page heading="BrainBox Reviews">
      <s-button slot="primary-action" href="/app/reviews">
        Manage reviews
      </s-button>

      <div className="bb-stack">
        <div className="bb-hero">
          <Aurora />
          <div className="bb-hero__row">
            <div>
              <span className="bb-hero__eyebrow">
                <span className="bb-dot" />
                {pro ? "Pro plan active" : "Free plan · every feature on"}
              </span>
              <h1 className="bb-hero__title">
                Turn happy buyers into <span className="bb-grad-text">5-star proof.</span>
              </h1>
              <p className="bb-hero__sub">
                {d.summary.count
                  ? `${d.summary.count} published review${d.summary.count === 1 ? "" : "s"} working for your store. ${d.reviewsThisMonth} new this month.`
                  : "Add the widget to your product page, then import reviews or let the automatic emails collect them."}
              </p>
              <div className="bb-hero__actions">
                <ExternalLink href={d.links.addWidget} className="bb-btn bb-btn--star">
                  Add widget to product page <span className="bb-arrow">↗</span>
                </ExternalLink>
                <Link to="/app/import" className="bb-btn bb-btn--ghost">
                  Import reviews
                </Link>
              </div>
            </div>
            <div className="bb-orb" style={{ "--p": mounted ? ratingPct : 0 } as Vars}>
              <div className="bb-orb__inner">
                <div className="bb-orb__num">{d.summary.count ? d.summary.average.toFixed(1) : "–"}</div>
                <div className="bb-orb__stars">★★★★★</div>
                <div className="bb-orb__label">{d.summary.count ? "average rating" : "no ratings yet"}</div>
              </div>
            </div>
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

        <div className="bb-stats">
          <StatCard index={0} icon="★" label="Published reviews" value={d.summary.count} colors={["#ffb400", "#ff7a1a"]} />
          <StatCard index={1} icon="✦" label="New this month" value={d.reviewsThisMonth} colors={["#7c5cff", "#ff4f8b"]} />
          <StatCard index={2} icon="◉" label="With photos" value={d.withPhotos} colors={["#19c39c", "#2f80ff"]} />
          <StatCard index={3} icon="✉" label="Request emails sent" value={d.requestsSent} colors={["#2f80ff", "#7c5cff"]} />
          <StatCard
            index={4}
            icon="↗"
            label="Email → review rate"
            value={d.conversion}
            suffix="%"
            colors={["#ff4f8b", "#ffb400"]}
          />
        </div>

        <div className="bb-two">
          <div className="bb-stack">
            <div className="bb-card">
              <h2 className="bb-card__title">Set up your storefront</h2>
              <p className="bb-card__sub">Each step opens your theme editor in a new tab with the block ready to save.</p>
              <div className="bb-steps">
                {steps.map((s, i) => (
                  <ExternalLink key={s.title} href={s.href} className="bb-step">
                    <span className="bb-step__num" style={{ "--i": i } as Vars}>
                      {i + 1}
                    </span>
                    <span>
                      <span className="bb-step__title">{s.title}</span>
                      <span className="bb-step__desc" style={{ display: "block" }}>
                        {s.desc}
                      </span>
                      <span className="bb-step__ext">Open theme editor ↗</span>
                    </span>
                  </ExternalLink>
                ))}
              </div>
            </div>

            <div className="bb-card">
              <h2 className="bb-card__title">Latest reviews</h2>
              <p className="bb-card__sub">The newest reviews across your store.</p>
              {d.recent.length === 0 ? (
                <div className="bb-empty">
                  <span className="bb-empty__icon">⭐</span>
                  <p>No reviews yet. Import the ones you already have, or add one by hand to see the widget in action.</p>
                  <Link to="/app/import" className="bb-btn bb-btn--ink">
                    Import reviews
                  </Link>
                </div>
              ) : (
                <div className="bb-feed">
                  {d.recent.map((r, i) => (
                    <Link key={r.id} to={`/app/reviews/${r.id}`} className="bb-review" style={{ "--i": i } as Vars}>
                      <Avatar name={r.author} />
                      <div>
                        <div className="bb-review__top">
                          <span className="bb-review__name">{r.author}</span>
                          <StarText rating={r.rating} />
                        </div>
                        <div className="bb-review__text">{r.title || r.body || "(no text)"}</div>
                        <div className="bb-review__meta">
                          {r.product} · {formatDate(r.createdAt)}
                        </div>
                      </div>
                      <span className={`bb-chip bb-chip--${r.status}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bb-stack">
            <div className="bb-card">
              <h2 className="bb-card__title">Rating breakdown</h2>
              <p className="bb-card__sub">
                {d.summary.count ? `Based on ${d.summary.count} published reviews` : "Fills in as reviews arrive"}
              </p>
              <div className="bb-bars">
                {[5, 4, 3, 2, 1].map((n, i) => {
                  const count = d.summary.distribution[n] ?? 0;
                  const pct = d.summary.count ? Math.round((count / d.summary.count) * 100) : 0;
                  return (
                    <div key={n} className="bb-bar">
                      <span>{n} ★</span>
                      <div className="bb-bar__track">
                        <div className="bb-bar__fill" style={{ width: mounted ? `${pct}%` : 0, "--i": i } as Vars} />
                      </div>
                      <span className="bb-bar__count">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bb-plan">
              <span className={`bb-plan__badge${pro ? " bb-plan__badge--pro" : ""}`}>{pro ? "Pro" : "Free plan"}</span>
              <h3>{pro ? "You're on Pro" : "Every feature, free"}</h3>
              <p>
                {pro
                  ? "No watermark on widgets or emails, and unlimited review request emails."
                  : `Widgets and emails carry a small "Powered by BrainBox Reviews" note. Go Pro for $${PRO_PRICE}/month to remove it and send unlimited emails.`}
              </p>
              <div className="bb-meter-label">
                <span>Request emails this month</span>
                <span>
                  {d.emailsUsed}
                  {pro ? " · unlimited" : ` / ${FREE_MONTHLY_EMAILS}`}
                </span>
              </div>
              <div className="bb-meter">
                <i style={{ width: mounted ? `${emailPct}%` : 0 }} />
              </div>
              {!pro && (
                <div style={{ marginTop: 14 }}>
                  <Link to="/app/plans" className="bb-btn bb-btn--star">
                    Try Pro free for {PRO_TRIAL_DAYS} days <span className="bb-arrow">→</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
