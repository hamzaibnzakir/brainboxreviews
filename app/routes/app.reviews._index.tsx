import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useFetcher, useLoaderData, useLocation, useNavigate } from "react-router";
import type { Prisma } from "@prisma/client";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import {
  SOURCE_LABELS,
  deleteReviews,
  setFeatured,
  setReviewStatus,
  type ReviewStatus,
} from "../models/reviews.server";
import { StatusBadge, Stars, formatDate, withParams } from "../components/ui";
import { Empty } from "../components/brand";

const PER_PAGE = 25;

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

  const [total, rows, counts] = await Promise.all([
    db.review.count({ where }),
    db.review.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { _count: { select: { media: true } } },
    }),
    db.review.groupBy({ by: ["status"], where: { shop: session.shop }, _count: { _all: true } }),
  ]);

  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PER_PAGE)),
    filters: { status, rating, source, q },
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Record<string, number>,
    reviews: rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body.slice(0, 160),
      author: r.authorName,
      product: r.productTitle,
      status: r.status,
      featured: r.featured,
      verified: r.verified,
      source: SOURCE_LABELS[r.source] ?? r.source,
      media: r._count.media,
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

export default function ReviewsPage() {
  const d = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const location = useLocation();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string[]>([]);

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
  const toggle = (id: string, on: boolean) =>
    setSelected((s) => (on ? [...new Set([...s, id])] : s.filter((x) => x !== id)));
  const allOnPage = d.reviews.length > 0 && d.reviews.every((r) => selected.includes(r.id));
  const busy = fetcher.state !== "idle";
  const go = (changes: Record<string, string | number | null>) =>
    navigate(`/app/reviews${withParams(location.search, { page: null, ...changes })}`);

  const tabs = [
    { key: "", label: "All", count: 0 },
    { key: "pending", label: "Pending", count: d.counts.pending ?? 0 },
    { key: "published", label: "Published", count: 0 },
    { key: "rejected", label: "Hidden", count: 0 },
  ];

  return (
    <s-page heading="Reviews" inlineSize="large">
      <s-button slot="primary-action" href="/app/reviews/new">
        Add review
      </s-button>
      <s-button slot="secondary-actions" href="/app/import">
        Import reviews
      </s-button>

      <s-section padding="none">
        <div className="bb-tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.key} type="button" role="tab" className="bb-tab" aria-selected={d.filters.status === t.key} onClick={() => go({ status: t.key })}>
              {t.label}
              {t.count ? <span className="bb-count">{t.count}</span> : null}
            </button>
          ))}
        </div>
        <s-stack direction="block" gap="base" padding="base">

          <Form method="get">
            <input type="hidden" name="status" value={d.filters.status} />
            <s-grid gridTemplateColumns="2fr 1fr 1fr auto" gap="base" alignItems="end">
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
                <s-option value="manual">Added by you</s-option>
                <s-option value="imported">All imported</s-option>
                <s-option value="aliexpress">AliExpress</s-option>
                <s-option value="amazon">Amazon</s-option>
                <s-option value="temu">Temu</s-option>
                <s-option value="csv">CSV</s-option>
              </s-select>
              <s-button type="submit">Filter</s-button>
            </s-grid>
          </Form>

          {selected.length > 0 && (
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-text>{selected.length} selected</s-text>
              <s-button disabled={busy} onClick={() => bulk("published")}>Publish</s-button>
              <s-button disabled={busy} onClick={() => bulk("rejected")}>Hide</s-button>
              <s-button disabled={busy} onClick={() => bulk("feature")}>Feature</s-button>
              <s-button disabled={busy} onClick={() => bulk("unfeature")}>Unfeature</s-button>
              <s-button disabled={busy} tone="critical" onClick={() => bulk("delete")}>Delete</s-button>
            </s-stack>
          )}
        </s-stack>

        {d.reviews.length === 0 ? (
          <Empty icon="search" title={d.filters.q || d.filters.rating || d.filters.source || d.filters.status ? "No reviews match" : "No reviews yet"}>
            <p>{d.filters.q || d.filters.rating || d.filters.source || d.filters.status ? "Try other filters or clear the search." : "Import the reviews you already have, or add one by hand."}</p>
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
              <s-table-header>
                <s-checkbox
                  accessibilityLabel="Select all on this page"
                  checked={allOnPage}
                  onChange={(e) => {
                    const on = e.currentTarget.checked;
                    setSelected((s) =>
                      on ? [...new Set([...s, ...d.reviews.map((r) => r.id)])] : s.filter((id) => !d.reviews.some((r) => r.id === id)),
                    );
                  }}
                />
              </s-table-header>
              <s-table-header listSlot="primary">Review</s-table-header>
              <s-table-header>Rating</s-table-header>
              <s-table-header>Product</s-table-header>
              <s-table-header>Source</s-table-header>
              <s-table-header>Status</s-table-header>
              <s-table-header>Date</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {d.reviews.map((r) => (
                <s-table-row key={r.id}>
                  <s-table-cell>
                    <s-checkbox
                      accessibilityLabel={`Select review by ${r.author}`}
                      checked={selected.includes(r.id)}
                      onChange={(e) => toggle(r.id, e.currentTarget.checked)}
                    />
                  </s-table-cell>
                  <s-table-cell>
                    <s-stack direction="block" gap="small-100">
                      <s-link href={`/app/reviews/${r.id}`}>{r.title || r.body || "(no text)"}</s-link>
                      <s-text color="subdued">
                        {r.author}
                        {r.verified ? " · Verified" : ""}
                        {r.media ? ` · ${r.media} media` : ""}
                        {r.replied ? " · Replied" : ""}
                        {r.featured ? " · Featured" : ""}
                      </s-text>
                    </s-stack>
                  </s-table-cell>
                  <s-table-cell>
                    <Stars rating={r.rating} />
                  </s-table-cell>
                  <s-table-cell>{r.product}</s-table-cell>
                  <s-table-cell>{r.source}</s-table-cell>
                  <s-table-cell>
                    <StatusBadge status={r.status} />
                  </s-table-cell>
                  <s-table-cell>{formatDate(r.createdAt)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
        <s-box padding="base">
          <s-text color="subdued">
            {d.total} review{d.total === 1 ? "" : "s"} · page {d.page} of {d.pages}
          </s-text>
        </s-box>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
