import { useEffect } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import {
  SOURCE_LABELS,
  deleteReviews,
  setReply,
  syncProductRating,
} from "../models/reviews.server";
import { clean } from "../lib/moderation";
import { StatusBadge, Stars, formatDate } from "../components/ui";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const review = await db.review.findFirst({
    where: { id: params.id, shop: session.shop },
    include: { media: { orderBy: { position: "asc" } }, reward: true },
  });
  if (!review) throw new Response("Review not found", { status: 404 });
  return {
    review: {
      ...review,
      createdAt: review.createdAt.toISOString(),
      repliedAt: review.repliedAt?.toISOString() ?? null,
      sourceLabel: SOURCE_LABELS[review.source] ?? review.source,
      ip: undefined,
    },
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const id = params.id!;
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const review = await db.review.findFirst({ where: { id, shop } });
  if (!review) throw new Response("Review not found", { status: 404 });

  if (intent === "delete") {
    await deleteReviews(shop, [id]);
    return redirect("/app/reviews");
  }
  if (intent === "reply") {
    await setReply(shop, id, clean(form.get("reply"), 3000));
    return { ok: true, message: "Reply saved" };
  }
  if (intent === "save") {
    const rating = Math.min(5, Math.max(1, Number(form.get("rating")) || review.rating));
    const status = String(form.get("status"));
    await db.review.update({
      where: { id },
      data: {
        rating,
        status: ["published", "pending", "rejected"].includes(status) ? status : review.status,
        title: clean(form.get("title"), 150),
        body: clean(form.get("body"), 5000) || review.body,
        authorName: clean(form.get("authorName"), 80) || review.authorName,
        featured: form.get("featured") === "on",
      },
    });
    await syncProductRating(shop, review.productId);
    return { ok: true, message: "Review saved" };
  }
  if (intent === "deleteMedia") {
    await db.reviewMedia.deleteMany({ where: { id: String(form.get("mediaId")), reviewId: id } });
    return { ok: true, message: "Removed" };
  }
  return { ok: false, message: "Unknown action" };
};

export default function ReviewDetail() {
  const { review } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const nav = useNavigation();
  const shopify = useAppBridge();
  const busy = nav.state !== "idle";

  useEffect(() => {
    if (result?.message) shopify.toast.show(result.message, { isError: !result.ok });
  }, [result, shopify]);

  return (
    <s-page heading={review.title || `Review by ${review.authorName}`} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/reviews">
        Reviews
      </s-link>

      <s-section heading="Review">
        <s-stack direction="block" gap="base">
          <s-stack direction="inline" gap="base" alignItems="center">
            <Stars rating={review.rating} />
            <StatusBadge status={review.status} />
            {review.verified && <s-badge tone="success">Verified buyer</s-badge>}
            {review.featured && <s-badge tone="info">Featured</s-badge>}
          </s-stack>
          <s-paragraph>{review.body}</s-paragraph>
          {review.media.length > 0 && (
            <s-stack direction="inline" gap="base">
              {review.media.map((m) => (
                <s-stack key={m.id} direction="block" gap="small-100" alignItems="center">
                  {m.url ? (
                    m.type === "video" ? (
                      <video src={m.url} poster={m.thumbnailUrl ?? undefined} controls width={160} style={{ borderRadius: 8 }}>
                        <track kind="captions" />
                      </video>
                    ) : (
                      <a href={m.url} target="_blank" rel="noreferrer">
                        <img src={m.url} alt="Customer upload" width={110} height={110} style={{ objectFit: "cover", borderRadius: 8 }} />
                      </a>
                    )
                  ) : (
                    <s-box padding="base" borderWidth="base" borderRadius="base">
                      <s-text color="subdued">Processing…</s-text>
                    </s-box>
                  )}
                  <Form method="post">
                    <input type="hidden" name="intent" value="deleteMedia" />
                    <input type="hidden" name="mediaId" value={m.id} />
                    <s-button type="submit" variant="tertiary" tone="critical" disabled={busy}>
                      Remove
                    </s-button>
                  </Form>
                </s-stack>
              ))}
            </s-stack>
          )}
        </s-stack>
      </s-section>

      <s-section heading="Your public reply">
        <Form method="post">
          <input type="hidden" name="intent" value="reply" />
          <s-stack direction="block" gap="base">
            <s-text-area
              label="Reply"
              labelAccessibilityVisibility="exclusive"
              name="reply"
              rows={4}
              defaultValue={review.reply ?? ""}
              placeholder="Thank the customer or address their concern. Shown under the review."
            />
            <s-stack direction="inline" gap="base">
              <s-button type="submit" variant="primary" disabled={busy}>
                Save reply
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
      </s-section>

      <s-section heading="Edit">
        <Form method="post">
          <input type="hidden" name="intent" value="save" />
          <s-stack direction="block" gap="base">
            <s-grid gridTemplateColumns="1fr 1fr" gap="base">
              <s-select label="Status" name="status" value={review.status}>
                <s-option value="published">Published</s-option>
                <s-option value="pending">Pending</s-option>
                <s-option value="rejected">Hidden</s-option>
              </s-select>
              <s-select label="Rating" name="rating" value={String(review.rating)}>
                {[5, 4, 3, 2, 1].map((n) => (
                  <s-option key={n} value={String(n)}>
                    {n} stars
                  </s-option>
                ))}
              </s-select>
            </s-grid>
            <s-text-field label="Title" name="title" defaultValue={review.title} />
            <s-text-area label="Review" name="body" rows={5} defaultValue={review.body} />
            <s-text-field label="Customer name" name="authorName" defaultValue={review.authorName} />
            <s-checkbox name="featured" label="Feature this review (shown first and in the carousel)" defaultChecked={review.featured} />
            <s-stack direction="inline" gap="base">
              <s-button type="submit" variant="primary" disabled={busy}>
                Save
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
      </s-section>

      <s-section slot="aside" heading="Details">
        <s-stack direction="block" gap="small-200">
          <s-text>Product: {review.productTitle || review.productId}</s-text>
          <s-text>Customer: {review.authorName}</s-text>
          {review.authorEmail && <s-text>Email: {review.authorEmail}</s-text>}
          {review.authorCountry && <s-text>Country: {review.authorCountry}</s-text>}
          <s-text>Source: {review.sourceLabel}</s-text>
          <s-text>Submitted: {formatDate(review.createdAt)}</s-text>
          <s-text>Helpful votes: {review.helpfulCount}</s-text>
          {review.reward && <s-text>Reward code: {review.reward.code}</s-text>}
        </s-stack>
      </s-section>

      <s-section slot="aside" heading="Danger zone">
        <Form
          method="post"
          onSubmit={(e) => {
            if (!confirm("Delete this review? This can't be undone.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="intent" value="delete" />
          <s-button type="submit" tone="critical" disabled={busy}>
            Delete review
          </s-button>
        </Form>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
