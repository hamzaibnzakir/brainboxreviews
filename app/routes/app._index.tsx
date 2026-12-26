import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { Ref } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useRevalidator, useSubmit } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getRatingSummary } from "../models/reviews.server";
import { dayKey, getSettings } from "../models/shop.server";
import { readLook } from "../models/widgets.server";
import { syncPlan, testBillingFor } from "../lib/billing.server";
import { FREE_DAILY_EMAILS, PRO_ANNUAL_MONTHLY, PRO_TRIAL_DAYS, isPro } from "../lib/plans";
import { emailConfigured } from "../lib/email.server";
import { recentProductHandles } from "../lib/products.server";
import { timeAgo } from "../components/Stars";
import { Avatar, Card, Empty, Icon, RATING_LIGHT, StarIcon, Stars, Tile, useMounted, type IconName } from "../components/brand";
import { Stage, type StageControls, type StagePick } from "../components/Stage";
import { reviewGoal } from "../lib/goal";
import { entryAt, packHistory, type ReviewHistory } from "../lib/history";
import type { loader as pulseLoader } from "./app.pulse";
import { SetupChecklist, type SetupStep } from "../components/SetupChecklist";
import { useThemeStatus } from "../components/useThemeStatus";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  const shop = session.shop;
  const [{ plan }, settings, [productHandle], { look }] = await Promise.all([
    testBillingFor(shop, admin).then((test) => syncPlan(shop, billing, test)),
    getSettings(shop),
    recentProductHandles(admin, 1),
    readLook(admin),
  ]);

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const DAYS = 30;
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - (DAYS - 1));

  const [totalReviews, summary, pending, unansweredQuestions, withPhotos, reviewsThisMonth, recent, requestsSent, requestsCompleted, lately, published, photographed] =
    await Promise.all([
      db.review.count({ where: { shop } }),
      getRatingSummary(shop),
      db.review.count({ where: { shop, status: "pending" } }),
      db.question.count({ where: { shop, answer: null, status: { not: "rejected" } } }),
      db.review.count({ where: { shop, media: { some: {} } } }),
      db.review.count({ where: { shop, createdAt: { gte: monthStart } } }),
      // Eight, because eight different reviews are printed on the cards of the 3D star.
      db.review.findMany({
        where: { shop, status: { not: "rejected" } },
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { media: { where: { url: { not: "" } }, orderBy: { position: "asc" }, take: 1 } },
      }),
      db.reviewRequest.count({ where: { shop, sentAt: { not: null } } }),
      db.reviewRequest.count({ where: { shop, status: "completed", sentAt: { not: null } } }),
      db.review.findMany({ where: { shop, createdAt: { gte: since } }, select: { createdAt: true }, take: 20_000 }),
      // The star is made of these: every published review in the order it was written.
      db.review.findMany({ where: { shop, status: "published" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, rating: true, createdAt: true }, take: 10_000 }),
      db.review.findMany({
        where: { shop, status: "published", media: { some: { type: "image", url: { not: "" } } } },
        orderBy: { createdAt: "desc" },
        select: { id: true, media: { where: { type: "image", url: { not: "" } }, orderBy: { position: "asc" }, take: 1, select: { url: true, thumbnailUrl: true } } },
        take: 8,
      }),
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
    lookPicked: look !== null,
    totalReviews,
    daily,
    history: packHistory(published, summary.count, photographed.map((r) => ({ id: r.id, url: r.media[0].thumbnailUrl ?? r.media[0].url }))),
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
      photo: r.media[0] ? (r.media[0].thumbnailUrl ?? (r.media[0].type === "image" ? r.media[0].url : null)) : null,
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

const shortDate = (d: Date) => d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });

/** The rating and date of the card under the pointer. On its own, so moving the mouse redraws only this. */
function Tip({ history, tell }: { history: ReviewHistory; tell: Ref<(rank: number | null) => void> }) {
  const [rank, setRank] = useState<number | null>(null);
  useImperativeHandle(tell, () => setRank, []);
  if (rank === null || rank >= history.count) return null;
  const at = entryAt(history, rank);
  return (
    <span className="bb-tip" aria-hidden="true">
      {at.several ? "Around" : `${at.rating} star${at.rating === 1 ? "" : "s"},`} {shortDate(at.date)}
    </span>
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
  const goal = reviewGoal(d.summary.count);
  const isNew = d.totalReviews === 0;

  const steps: SetupStep[] = [
    { id: "product", title: "Add your first product", desc: "The review blocks live on product pages, so your store needs at least one product.", href: d.links.addProduct, cta: "Add product", done: d.hasProducts },
    { id: "embed", title: "Turn on the BrainBox app embed", desc: "Adds star ratings to Google search results and the floating reviews tab. One switch in your theme editor.", href: d.links.enableEmbed, cta: "Open theme editor", done: live("brainbox-core"), checking },
    { id: "widget", title: "Add the reviews widget to product pages", desc: "The rating summary, photos and reviews, placed under each product.", href: d.links.addWidget, cta: "Add reviews widget", done: live("product-reviews"), checking },
    { id: "badge", title: "Add the star rating badge", desc: "Stars and review count under the product title, where shoppers decide.", href: d.links.addBadge, cta: "Add star badge", done: live("star-rating"), checking },
    { id: "reviews", title: "Bring in your first reviews", desc: "Switching from another review app? Import its CSV export. New reviews come in from your shoppers.", href: "/app/import", cta: "Import reviews", done: d.totalReviews > 0 },
    { id: "look", title: "Choose how your widgets look", desc: "See your own reviews in four looks and pick one for your whole store.", href: "/app/widgets", cta: "Open Widgets", done: d.lookPicked, optional: true },
    { id: "qa", title: "Add Questions & answers", desc: "Shoppers ask on the product page, you answer once and everyone sees it.", href: d.links.addQa, cta: "Add Q&A block", done: live("questions"), checking, optional: true },
    { id: "carousel", title: "Show a reviews carousel on your homepage", desc: "Your best reviews where new visitors land.", href: d.links.addCarousel, cta: "Add carousel", done: live("reviews-carousel"), checking, optional: true },
  ];
  // Until there is a product, the theme steps cannot work; show only what can be done now.
  const visible = d.hasProducts ? steps : steps.filter((s) => ["product", "reviews"].includes(s.id));
  const photoShare = d.totalReviews ? Math.round((d.withPhotos / d.totalReviews) * 100) : 0;

  const stage = useRef<StageControls | null>(null);
  const tell = useRef<(rank: number | null) => void>(null);
  const submit = useSubmit();
  const [only, setOnly] = useState(0);
  const waiting = useMemo(() => d.recent.filter((r) => r.status === "pending"), [d.recent]);
  const newest = d.recent.find((r) => r.status === "published");

  // Opening a card. Waiting reviews are here already; one from the star is looked up by its place in line.
  const [picked, setPicked] = useState<StagePick | null>(null);
  const lookup = useFetcher<typeof pulseLoader>();
  const { load } = lookup;
  const onPick = useCallback(
    (pick: StagePick | null) => {
      setPicked(pick);
      if (pick?.rank !== undefined) void load(`/app/pulse?at=${pick.rank}`);
    },
    [load],
  );
  const onPoint = useCallback((rank: number | null) => tell.current?.(rank), []);
  const found = lookup.state === "idle" ? lookup.data?.review : null;
  const open = picked ? (picked.id ? d.recent.find((r) => r.id === picked.id) : found) : undefined;
  useEffect(() => {
    if (picked?.rank !== undefined && found) stage.current?.show(found);
  }, [picked, found]);

  const nextStep = visible.find((s) => !s.done && !s.checking);
  const doneSteps = visible.filter((s) => s.done).length;
  const level = isNew ? (doneSteps / visible.length) * 0.6 : goal.level;

  // While Home is open, look for new reviews every 45 seconds.
  const pulse = useFetcher<typeof pulseLoader>();
  const revalidator = useRevalidator();
  const ask = useRef(() => {});
  useEffect(() => {
    ask.current = () => {
      if (pulse.state === "idle" && document.visibilityState === "visible") void pulse.load("/app/pulse");
    };
  }, [pulse]);
  useEffect(() => {
    const look = () => ask.current();
    const t = setInterval(look, 45_000);
    window.addEventListener("focus", look);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", look);
    };
  }, []);
  const total = pulse.data?.total;
  const asked = useRef(d.totalReviews);
  useEffect(() => {
    if (total !== undefined && total > asked.current) void revalidator.revalidate();
    asked.current = Math.max(asked.current, total ?? 0, d.totalReviews);
  }, [total, d.totalReviews, revalidator]);
  // A new one shows itself, then takes its place: in the star, or among the reviews that wait.
  const seen = useRef(d.totalReviews);
  useEffect(() => {
    if (d.totalReviews > seen.current && d.recent[0]) stage.current?.addReview(undefined, d.recent[0]);
    seen.current = d.totalReviews;
  }, [d.totalReviews, d.recent]);

  return (
    <s-page heading="Home" inlineSize="large">
      <s-button slot="primary-action" variant="primary" href="/app/reviews">
        View reviews
      </s-button>
      <s-button slot="secondary-actions" href="/app/import">
        Import reviews
      </s-button>

      <div className="bb-page">
        <Stage scene="star" className={`bb-hero${picked ? " is-picked" : ""}`} floor reviews={d.recent} history={isNew ? undefined : d.history} waiting={waiting} only={only} level={level} onPick={onPick} onPoint={onPoint} handle={stage} label="Your reviews at a glance">
          <div className="bb-hero__star" data-anchor="0">
            {newest && (
              <span className="bb-tide">
                <b>Newest</b> {timeAgo(newest.createdAt)}
              </span>
            )}
            {d.history.count > 1 && (
              <span className="bb-tide bb-tide--first">
                <b>First review</b> {shortDate(new Date(d.history.days[0] * 86_400_000))}
              </span>
            )}
          </div>
          <Tip history={d.history} tell={tell} />
          <div className="bb-hero__focus" data-focus />

          <div className="bb-hero__copy" data-quiet="">
            {isNew ? (
              <>
                <h2>Light your first star</h2>
                <p>Every setup step fills it a little. Reviews do the rest.</p>
              </>
            ) : (
              <>
                <div className="bb-hero__num">{d.summary.count ? d.summary.average.toFixed(1) : "–"}</div>
                <Stars rating={d.summary.average || 0} size="lg" />
                <p data-quiet="">
                  {d.summary.count.toLocaleString()} published review{d.summary.count === 1 ? "" : "s"}, stacked by date. {goal.left.toLocaleString()} more to fill the star.
                  {waiting.length > 0 && " The loose cards wait for your approval."}
                </p>
              </>
            )}
          </div>

          {isNew ? (
            <div className="bb-glass bb-hero__next" data-glass="20">
              <span className="bb-glass__label">
                {doneSteps} of {visible.length} steps done
              </span>
              <b>{nextStep ? nextStep.title : checking ? "Checking your theme" : "You're ready for reviews"}</b>
              {nextStep && (
                <a className="bb-round bb-round--go" href={nextStep.href} target={nextStep.href.startsWith("/app") ? undefined : "_blank"} rel="noreferrer">
                  {nextStep.cta} <Icon name="arrow" size={16} />
                </a>
              )}
            </div>
          ) : (
            <>
            <div className="bb-glass bb-light" data-glass="22" role="group" aria-label="Light up one rating in the star">
              {[5, 4, 3, 2, 1].map((n) => {
                const count = d.summary.distribution[n] ?? 0;
                return (
                  <button key={n} type="button" aria-pressed={only === n} disabled={!count} aria-label={`${count.toLocaleString()} with ${n} star${n === 1 ? "" : "s"}`} onClick={() => setOnly(only === n ? 0 : n)}>
                    <span>
                      {n} <StarIcon color={RATING_LIGHT[n]} />
                    </span>
                    <b className="bb-num">{count.toLocaleString()}</b>
                  </button>
                );
              })}
            </div>
            <div className="bb-hero__stats">
              <div className="bb-glass" data-glass="18">
                <span className="bb-glass__label">Last 30 days</span>
                <b className="bb-num">{d.last30}</b>
                <div className="bb-spark" aria-hidden="true">
                  {d.daily.map((n, i) => (
                    <i key={i} style={{ height: mounted ? `${Math.max(8, (n / peak) * 100)}%` : "8%" }} />
                  ))}
                </div>
              </div>
              <div className="bb-glass" data-glass="18">
                <span className="bb-glass__label">With photos or video</span>
                <b className="bb-num">{d.withPhotos}</b>
                <span className="bb-glass__hint">{d.totalReviews ? `${photoShare}% of all reviews` : "None yet"}</span>
              </div>
              <Link to="/app/requests" className="bb-glass" data-glass="18">
                <span className="bb-glass__label">Emails that became reviews</span>
                <b className="bb-num">{d.conversion}%</b>
                <span className="bb-glass__hint">{d.requestsSent.toLocaleString()} sent so far</span>
              </Link>
            </div>
            </>
          )}

          {picked && (
            <div className="bb-glass bb-hero__detail" data-glass="20" role="dialog" aria-label={open ? `Review by ${open.author}` : "Review"} aria-busy={!open}>
              <button type="button" className="bb-hero__close" aria-label="Close" onClick={() => stage.current?.closeCard()}>
                <Icon name="x" size={16} />
              </button>
              <b>{open ? open.author : "Finding this review"}</b>
              <span className="bb-glass__hint">{open ? `${open.product}, ${timeAgo(open.createdAt)}` : "One moment"}</span>
              {open && <p>{open.body || open.title}</p>}
              <div>
                {open && (
                  <Link to={`/app/reviews/${open.id}`} className="bb-round bb-round--go">
                    Open review
                  </Link>
                )}
                {open?.status === "pending" && (
                  <button
                    type="button"
                    className="bb-round bb-round--line"
                    onClick={() => {
                      void submit({ intent: "published", ids: open.id }, { method: "post", action: "/app/reviews", navigate: false, fetcherKey: `publish-${open.id}` });
                      stage.current?.closeCard(true);
                    }}
                  >
                    Publish
                  </button>
                )}
              </div>
            </div>
          )}
        </Stage>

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
                  {d.recent.slice(0, 5).map((r) => (
                    <Link key={r.id} to={`/app/reviews/${r.id}`} className="bb-review">
                      {r.photo ? <img className="bb-review__photo" src={r.photo} alt="" loading="lazy" /> : <Avatar name={r.author} />}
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
