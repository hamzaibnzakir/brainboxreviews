import { useEffect, useState } from "react";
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
import { isPro } from "../lib/plans";
import { aiConfigured, draftReply } from "../lib/ai.server";
import { getSettings } from "../models/shop.server";
import { parseAnswers, parseQuestions } from "../lib/review-questions";
import { ProChip } from "../components/pro";
import { StatusBadge, Stars, formatDate } from "../components/ui";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const review = await db.review.findFirst({
    where: { id: params.id, shop: session.shop },
    include: { media: { orderBy: { position: "asc" } }, reward: true },
  });
  if (!review) throw new Response("Review not found", { status: 404 });
  const settings = await getSettings(session.shop);
  const answers = parseAnswers(review.attributes);
  const answerList = parseQuestions(settings.formQuestions)
    .filter((q) => answers[q.id] != null)
    .map((q) => ({ label: q.label, value: q.type === "scale" ? `${answers[q.id]}/5 (${q.low} to ${q.high})` : String(answers[q.id]) }));
  return {
    pro: isPro(settings.plan),
    aiReady: aiConfigured(),
    answers: answerList,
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
  if (intent === "ai-draft") {
    const settings = await getSettings(shop);
    if (!isPro(settings.plan)) return { ok: false, message: "AI reply drafts are a Pro feature" };
    const draft = await draftReply({
      shopName: settings.shopName ?? shop.replace(".myshopify.com", ""),
      productTitle: review.productTitle,
      review: { rating: review.rating, title: review.title, body: review.body, author: review.authorName },
    });
    if (!draft) return { ok: false, message: "Couldn't write a draft right now. Please try again." };
    return { ok: true, message: "Draft ready. Edit it, then save.", draft };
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
  const { review, pro, aiReady, answers } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const nav = useNavigation();
  const shopify = useAppBridge();
  const busy = nav.state !== "idle";

  const [reply, setReplyText] = useState(review.reply ?? "");
  // Put a new AI draft into the reply box (state adjusted during render, not in an effect).
  const [handled, setHandled] = useState(result);
  if (result !== handled) {
    setHandled(result);
    if (result && "draft" in result && result.draft) setReplyText(result.draft);
  }
  useEffect(() => {
    if (result?.message) shopify.toast.show(result.message, { isError: !result.ok });
  }, [result, shopify]);

  return (
    <s-page heading={`Review by ${review.authorName}`} inlineSize="base">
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
          {review.title && <s-heading>{review.title}</s-heading>}
          <p className="bb-quote">{review.body}</p>
          {answers.length > 0 && (
            <s-stack direction="inline" gap="base">
              {answers.map((a) => (
                <s-badge key={a.label}>
                  {a.label}: {a.value}
                </s-badge>
              ))}
            </s-stack>
          )}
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
              value={reply}
              onInput={(e: Event) => setReplyText((e.currentTarget as HTMLTextAreaElement).value)}
              placeholder="Thank the customer or address their concern. Shown under the review."
            />
            <s-stack direction="inline" gap="base">
              <s-button type="submit" variant="primary" disabled={busy}>
                Save reply
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
        <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid #ebebeb" }}>
          {!aiReady ? (
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-text color="subdued">Draft replies with AI in one click.</s-text>
              <s-badge tone="info">Coming soon</s-badge>
            </s-stack>
          ) : pro ? (
            (
              <Form method="post">
                <input type="hidden" name="intent" value="ai-draft" />
                <s-button type="submit" icon="wand" disabled={busy}>
                  {busy ? "Writing…" : "Draft reply with AI"}
                </s-button>
              </Form>
            )
          ) : (
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-text color="subdued">Draft replies with AI in one click.</s-text>
              <ProChip />
              <s-link href="/app/plans">Try Pro free</s-link>
            </s-stack>
          )}
        </div>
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
        <dl className="bb-kv">
          <dt>Product</dt>
          <dd>{review.productTitle || review.productId}</dd>
          <dt>Customer</dt>
          <dd>{review.authorName}</dd>
          {review.authorEmail && (
            <>
              <dt>Email</dt>
              <dd>{review.authorEmail}</dd>
            </>
          )}
          {review.authorCountry && (
            <>
              <dt>Country</dt>
              <dd>{review.authorCountry}</dd>
            </>
          )}
          <dt>Source</dt>
          <dd>{review.sourceLabel}</dd>
          <dt>Submitted</dt>
          <dd>{formatDate(review.createdAt)}</dd>
          <dt>Helpful votes</dt>
          <dd>{review.helpfulCount}</dd>
          {review.reward && (
            <>
              <dt>Reward code</dt>
              <dd>
                <code>{review.reward.code}</code>
              </dd>
            </>
          )}
        </dl>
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
