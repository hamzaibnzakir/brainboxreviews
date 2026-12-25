import { useCallback, useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, Link, useFetcher, useLoaderData, useLocation, useNavigate, useSubmit } from "react-router";
import type { Prisma } from "@prisma/client";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import {
  SOURCE_LABELS,
  deleteReviews,
  getRatingSummary,
  setFeatured,
  setReviewStatus,
  type ReviewStatus,
} from "../models/reviews.server";
import { MARKETPLACE_IMPORTS_ENABLED } from "../lib/plans";
import { reviewGoal } from "../lib/goal";
import { Stars, formatDate, withParams } from "../components/ui";
import { Avatar, Empty, Icon } from "../components/brand";
import { ReviewDeck } from "../components/ReviewDeck";
import { useTilt } from "../components/useTilt";

const PER_PAGE = 25;
const DECK_SIZE = 12;

type Media = { url: string; type: string; thumbnailUrl: string | null };
const photoOf = (media: Media[]) => {
  const m = media.find((x) => x.type === "image" || x.thumbnailUrl);
  return m ? (m.thumbnailUrl ?? m.url) : null;
};
const withMedia = {
  _count: { select: { media: true } },
  media: { where: { url: { not: "" } }, orderBy: { position: "asc" }, take: 3 },
} satisfies Prisma.ReviewInclude;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "";
  const rating = Number(url.searchParams.get("rating")) || 0;
  const source = url.searchParams.get("source") ?? "";
  const q = (url.searchParams.get("q") ?? "").trim();
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);

  const where: Prisma.ReviewWhereInput = {
    shop: session.shop,
    ...(status ? { status } : {}),
    ...(rating ? { rating } : {}),
    ...(source === "imported"
      ? { source: { in: ["csv", "aliexpress", "amazon", "temu", "other"] } }
      : source
        ? { source }
        : {}),
    ...(q
      ? {
          OR: [
            { body: { contains: q, mode: "insensitive" } },
            { title: { contains: q, mode: "insensitive" } },
            { authorName: { contains: q, mode: "insensitive" } },
            { authorEmail: { contains: q, mode: "insensitive" } },
            { productTitle: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, rows, counts, queue, printed, summary] = await Promise.all([
    db.review.count({ where }),
    db.review.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: withMedia,
    }),
    db.review.groupBy({ by: ["status"], where: { shop: session.shop }, _count: { _all: true } }),
    db.review.findMany({ where: { shop: session.shop, status: "pending" }, orderBy: { createdAt: "desc" }, take: DECK_SIZE, include: withMedia }),
    db.review.findMany({ where: { shop: session.shop, status: "published" }, orderBy: { createdAt: "desc" }, take: 8 }),
    getRatingSummary(session.shop),
  ]);

  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PER_PAGE)),
    filters: { status, rating, source, q },
    level: reviewGoal(summary.count).level,
    queue: queue.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body.slice(0, 900),
      author: r.authorName,
      product: r.productTitle,
      verified: r.verified,
      createdAt: r.createdAt.toISOString(),
      photo: photoOf(r.media),
      mediaCount: r._count.media,
    })),
    printed: printed.map((r) => ({ id: r.id, rating: r.rating, title: r.title, body: r.body.slice(0, 160), author: r.authorName })),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Record<string, number>,
    reviews: rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body.slice(0, 240),
      author: r.authorName,
      product: r.productTitle,
      status: r.status,
      featured: r.featured,
      verified: r.verified,
      source: SOURCE_LABELS[r.source] ?? r.source,
      media: r._count.media,
      photo: photoOf(r.media),
      replied: !!r.reply,
      createdAt: r.createdAt.toISOString(),
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const ids = String(form.get("ids") ?? "")
    .split(",")
    .filter(Boolean)
    .slice(0, 500);
  if (!ids.length) return { ok: false, message: "Select at least one review" };

  if (["published", "pending", "rejected"].includes(intent)) {
    await setReviewStatus(session.shop, ids, intent as ReviewStatus);
  } else if (intent === "feature" || intent === "unfeature") {
    await setFeatured(session.shop, ids, intent === "feature");
  } else if (intent === "delete") {
    await deleteReviews(session.shop, ids);
  } else {
    return { ok: false, message: "Unknown action" };
  }
  const verb: Record<string, string> = {
    published: "published",
    pending: "moved to pending",
    rejected: "hidden",
    feature: "featured",
    unfeature: "unfeatured",
    delete: "deleted",
  };
  return { ok: true, message: `${ids.length} review${ids.length === 1 ? "" : "s"} ${verb[intent]}` };
};

const STATUS: Record<string, [string, string]> = {
  published: ["published", "Published"],
  pending: ["pending", "Pending"],
  rejected: ["rejected", "Hidden"],
};

export default function ReviewsPage() {
  const d = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const submit = useSubmit();
  const shopify = useAppBridge();
  const location = useLocation();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string[]>([]);
  const wall = new URLSearchParams(location.search).get("view") === "wall";
  const tilt = useTilt<HTMLDivElement>();

  useEffect(() => {
    if (fetcher.data?.message) {
      shopify.toast.show(fetcher.data.message, { isError: !fetcher.data.ok });
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reacting to the finished bulk action
      if (fetcher.data.ok) setSelected([]);
    }
  }, [fetcher.data, shopify]);

  const bulk = (intent: string) => {
    if (intent === "delete" && !confirm(`Delete ${selected.length} review(s)? This can't be undone.`)) return;
    fetcher.submit({ intent, ids: selected.join(",") }, { method: "post" });
  };
  // Each deck decision gets its own request, so throwing cards quickly never cancels one.
  const decide = useCallback(
    (id: string, status: string) => void submit({ intent: status, ids: id }, { method: "post", action: "/app/reviews", navigate: false, fetcherKey: `deck-${id}-${status}` }),
    [submit],
  );
  const quickReply = useCallback(
    (id: string, reply: string) => {
      void submit({ intent: "reply", reply }, { method: "post", action: `/app/reviews/${id}`, navigate: false, fetcherKey: `reply-${id}` });
      shopify.toast.show("Reply saved. Now publish or hide the review.");
    },
    [submit, shopify],
  );
  const toggle = (id: string, on: boolean) =>
    setSelected((s) => (on ? [...new Set([...s, id])] : s.filter((x) => x !== id)));
  const allOnPage = d.reviews.length > 0 && d.reviews.every((r) => selected.includes(r.id));
  const busy = fetcher.state !== "idle";
  const go = (changes: Record<string, string | number | null>) =>
    navigate(`/app/reviews${withParams(location.search, { page: null, ...changes })}`);
  const filtered = Boolean(d.filters.q || d.filters.rating || d.filters.source || d.filters.status);
  const pending = d.counts.pending ?? 0;
  // Keeps the deck on screen for its "all caught up" moment after the last card is thrown.
  const [hadQueue, setHadQueue] = useState(pending > 0);
  if (pending > 0 && !hadQueue) setHadQueue(true);

  const tabs = [
    { key: "", label: "All", count: 0 },
    { key: "pending", label: "Pending", count: pending },
    { key: "published", label: "Published", count: 0 },
    { key: "rejected", label: "Hidden", count: 0 },
  ];

  return (
    <s-page heading="Reviews" inlineSize="large">
      <s-button slot="primary-action" variant="primary" href="/app/import">
        Import reviews
      </s-button>

      <div className="bb-page">
        {hadQueue && <ReviewDeck queue={d.queue} waiting={pending} printed={d.printed.length ? d.printed : d.queue} level={d.level} onDecide={decide} onReply={quickReply} />}

        <section className="bb-card bb-card--flush">
          <div className="bb-listhead">
            <div className="bb-tabs" role="tablist">
              {tabs.map((t) => (
                <button key={t.key} type="button" role="tab" className="bb-tab" aria-selected={d.filters.status === t.key} onClick={() => go({ status: t.key })}>
                  {t.label}
                  {t.count ? <span className="bb-count">{t.count}</span> : null}
                </button>
              ))}
            </div>
            <div className="bb-billing" role="group" aria-label="Layout">
              <button type="button" aria-pressed={!wall} onClick={() => go({ view: null })}>List</button>
              <button type="button" aria-pressed={wall} onClick={() => go({ view: "wall" })}>Wall</button>
            </div>
          </div>

          <div className="bb-filters">
            <Form method="get">
              <input type="hidden" name="status" value={d.filters.status} />
              {wall && <input type="hidden" name="view" value="wall" />}
              <s-query-container>
              <s-grid gridTemplateColumns="@container (inline-size > 560px) 2fr 1fr 1fr auto, 1fr 1fr" gap="base" alignItems="end">
                <s-search-field
                  label="Search"
                  labelAccessibilityVisibility="exclusive"
                  name="q"
                  placeholder="Search text, customer or product"
                  defaultValue={d.filters.q}
                />
                <s-select label="Rating" labelAccessibilityVisibility="exclusive" name="rating" value={String(d.filters.rating || "")}>
                  <s-option value="">All ratings</s-option>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <s-option key={n} value={String(n)}>
                      {n} stars
                    </s-option>
                  ))}
                </s-select>
                <s-select label="Source" labelAccessibilityVisibility="exclusive" name="source" value={d.filters.source}>
                  <s-option value="">All sources</s-option>
                  <s-option value="web">Website</s-option>
                  <s-option value="email">Review request email</s-option>
                  <s-option value="imported">All imported</s-option>
                  {MARKETPLACE_IMPORTS_ENABLED && (
                    <>
                      <s-option value="aliexpress">AliExpress</s-option>
                      <s-option value="amazon">Amazon</s-option>
                      <s-option value="temu">Temu</s-option>
                    </>
                  )}
                  <s-option value="csv">CSV</s-option>
                </s-select>
                <s-button type="submit">Filter</s-button>
              </s-grid>
              </s-query-container>
            </Form>

            {d.reviews.length > 0 && (
              <div className="bb-bulk">
                <s-checkbox
                  label={selected.length ? `${selected.length} selected` : "Select all on this page"}
                  checked={allOnPage}
                  onChange={(e) => {
                    const on = e.currentTarget.checked;
                    setSelected((s) =>
                      on ? [...new Set([...s, ...d.reviews.map((r) => r.id)])] : s.filter((id) => !d.reviews.some((r) => r.id === id)),
                    );
                  }}
                />
                {selected.length > 0 && (
                  <s-stack direction="inline" gap="small-200" alignItems="center">
                    <s-button disabled={busy} onClick={() => bulk("published")}>Publish</s-button>
                    <s-button disabled={busy} onClick={() => bulk("rejected")}>Hide</s-button>
                    <s-button disabled={busy} onClick={() => bulk("feature")}>Feature</s-button>
                    <s-button disabled={busy} onClick={() => bulk("unfeature")}>Unfeature</s-button>
                    <s-button disabled={busy} tone="critical" onClick={() => bulk("delete")}>Delete</s-button>
                  </s-stack>
                )}
              </div>
            )}
          </div>

          {d.reviews.length === 0 ? (
            <Empty icon="search" title={filtered ? "No reviews match" : "No reviews yet"}>
              <p>{filtered ? "Try other filters or clear the search." : "Import the reviews you already have, or let the automatic emails collect new ones."}</p>
            </Empty>
          ) : (
            <div ref={tilt} className={wall ? "bb-wall" : "bb-list"}>
              {d.reviews.map((r) => (
                <article key={r.id} className={`${wall ? "bb-wcard" : "bb-item"}${selected.includes(r.id) ? " is-on" : ""}`} data-tilt={wall ? "" : undefined}>
                  <span className="bb-item__check">
                    <s-checkbox
                      accessibilityLabel={`Select review by ${r.author}`}
                      checked={selected.includes(r.id)}
                      onChange={(e) => toggle(r.id, e.currentTarget.checked)}
                    />
                  </span>
                  <Link to={`/app/reviews/${r.id}`} className="bb-item__open">
                    <span className="bb-item__pic">
                      {r.photo ? <img src={r.photo} alt="" loading="lazy" /> : <Avatar name={r.author} />}
                      {r.photo && r.media > 1 && <i>+{r.media - 1}</i>}
                    </span>
                    <span className="bb-item__main">
                      <span className="bb-item__top">
                        <Stars rating={r.rating} />
                        <b>{r.author}</b>
                        {r.verified && (
                          <em>
                            <Icon name="check" size={12} /> Verified
                          </em>
                        )}
                      </span>
                      <span className="bb-item__text">
                        {r.title && <b>{r.title}. </b>}
                        {r.body || (r.title ? "" : "(no text)")}
                      </span>
                      <span className="bb-item__meta">
                        {[r.product, r.source, formatDate(r.createdAt), r.replied && "Replied", r.featured && "Featured"].filter(Boolean).join(", ")}
                      </span>
                    </span>
                  </Link>
                  <span className="bb-item__end">
                    <span className={`bb-pill bb-pill--${STATUS[r.status]?.[0] ?? "plain"}`}>{STATUS[r.status]?.[1] ?? r.status}</span>
                    <button type="button" className="bb-btn" onClick={() => decide(r.id, r.status === "published" ? "rejected" : "published")}>
                      {r.status === "published" ? "Hide" : "Publish"}
                    </button>
                  </span>
                </article>
              ))}
            </div>
          )}
          <div className="bb-card__foot">
            <span>
              {d.total} review{d.total === 1 ? "" : "s"}, page {d.page} of {d.pages}
            </span>
            {d.pages > 1 && (
              <s-stack direction="inline" gap="small-200">
                <s-button disabled={d.page <= 1} onClick={() => go({ page: d.page - 1 })}>Previous</s-button>
                <s-button disabled={d.page >= d.pages} onClick={() => go({ page: d.page + 1 })}>Next</s-button>
              </s-stack>
            )}
          </div>
        </section>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
