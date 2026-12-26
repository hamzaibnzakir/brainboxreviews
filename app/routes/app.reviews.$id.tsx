import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, redirect, useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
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
import { formatDate } from "../components/ui";
import { Avatar, Icon, Stars } from "../components/brand";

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
    // Merchants moderate reviews; they never change what the customer wrote.
    const status = String(form.get("status"));
    const wanted = ["published", "pending", "rejected"].includes(status) ? status : review.status;
    // Reviews typed in by a merchant (an old feature, now removed) can't be published.
    const next = review.source === "manual" && wanted === "published" ? review.status : wanted;
    await db.review.update({
      where: { id },
      data: { status: next, featured: form.get("featured") === "on" },
    });
    await syncProductRating(shop, review.productId);
    if (next !== wanted) return { ok: false, message: "Reviews added by hand can't be published" };
    return { ok: true, message: "Review saved" };
  }
  if (intent === "deleteMedia") {
    await db.reviewMedia.deleteMany({ where: { id: String(form.get("mediaId")), reviewId: id } });
    return { ok: true, message: "Removed" };
  }
  return { ok: false, message: "Unknown action" };
};

const STATE: Record<string, { tone: string; label: string; text: string }> = {
  published: { tone: "published", label: "Published", text: "Every shopper can see it." },
  pending: { tone: "pending", label: "Pending", text: "Waiting for you. Shoppers can't see it yet." },
  rejected: { tone: "rejected", label: "Hidden", text: "Only you can see it." },
};

export default function ReviewDetail() {
  const { review, pro, aiReady, answers } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const nav = useNavigation();
  const submit = useSubmit();
  const shopify = useAppBridge();
  const busy = nav.state !== "idle";
  const state = STATE[review.status] ?? STATE.pending;
  const live = review.status === "published";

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
      {review.status === "pending" && review.source !== "manual" && (
        <s-button
          slot="primary-action"
          variant="primary"
          disabled={busy}
          onClick={() => submit({ intent: "save", status: "published", ...(review.featured ? { featured: "on" } : {}) }, { method: "post" })}
        >
          Publish
        </s-button>
      )}

      <div className="bb-page">
        <div className="bb-desk">
          <article className={`bb-sheet${review.media.length ? " has-prints" : ""}${review.media.length > 2 ? " has-many" : ""}`}>
            <div className="bb-sheet__top">
              <Stars rating={review.rating} size="lg" />
              {review.featured && <span className="bb-pill bb-pill--info">Featured</span>}
            </div>
            {review.title && <h2>{review.title}</h2>}
            <p className="bb-sheet__body">{review.body}</p>
            {answers.length > 0 && (
              <dl className="bb-sheet__answers">
                {answers.map((a) => (
                  <div key={a.label}>
                    <dt>{a.label}</dt>
                    <dd>{a.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <footer>
              <Avatar name={review.authorName} />
              <span>
                <b>{review.authorName}</b>
                {review.verified && (
                  <em>
                    <Icon name="check" size={12} /> Verified buyer
                  </em>
                )}
                <small>
                  {review.productTitle || review.productId}, {formatDate(review.createdAt)}
                </small>
              </span>
            </footer>
            {review.media.length > 0 && (
              <div className="bb-prints">
                {review.media.map((m) => (
                  <figure key={m.id}>
                    {m.url ? (
                      m.type === "video" ? (
                        <video src={m.url} poster={m.thumbnailUrl ?? undefined} controls>
                          <track kind="captions" />
                        </video>
                      ) : (
                        <a href={m.url} target="_blank" rel="noreferrer" aria-label="Open photo in a new tab">
                          <img src={m.url} alt={`From ${review.authorName}`} />
                        </a>
                      )
                    ) : (
                      <span className="bb-prints__wait">Processing</span>
                    )}
                    <Form method="post">
                      <input type="hidden" name="intent" value="deleteMedia" />
                      <input type="hidden" name="mediaId" value={m.id} />
                      <s-button type="submit" variant="tertiary" tone="critical" disabled={busy}>
                        Remove
                      </s-button>
                    </Form>
                  </figure>
                ))}
              </div>
            )}
          </article>

          <section className="bb-slip" aria-labelledby="bb-reply-title">
            <div className="bb-slip__head">
              <h3 id="bb-reply-title">Your reply</h3>
              <span>
                {review.reply && review.repliedAt
                  ? live
                    ? `Under the review since ${formatDate(review.repliedAt)}`
                    : `Saved ${formatDate(review.repliedAt)}, shown once the review is published`
                  : live
                    ? "Every shopper sees it under the review"
                    : "Shown once the review is published"}
              </span>
            </div>
            <Form method="post">
              <input type="hidden" name="intent" value="reply" />
              <s-text-area
                label="Reply"
                labelAccessibilityVisibility="exclusive"
                name="reply"
                rows={4}
                value={reply}
                onInput={(e: Event) => setReplyText((e.currentTarget as HTMLTextAreaElement).value)}
                placeholder={review.rating < 4 ? "Say what you'll do about it. Other shoppers read this too." : "Thank them, or add something that helps the next shopper."}
              />
              <div className="bb-slip__acts">
                <s-button type="submit" variant="primary" disabled={busy}>
                  Save reply
                </s-button>
              </div>
            </Form>
            {aiReady && (
              <div className="bb-slip__more">
                {pro ? (
                  <Form method="post">
                    <input type="hidden" name="intent" value="ai-draft" />
                    <s-button type="submit" icon="wand" disabled={busy}>
                      {busy ? "Writing…" : "Draft reply with AI"}
                    </s-button>
                  </Form>
                ) : (
                  <s-stack direction="inline" gap="small-200" alignItems="center">
                    <s-text color="subdued">Draft replies with AI in one click.</s-text>
                    <ProChip />
                    <s-link href="/app/plans">Try Pro free</s-link>
                  </s-stack>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      <s-section slot="aside" heading="On your store">
        <Form method="post">
          <input type="hidden" name="intent" value="save" />
          <s-stack direction="block" gap="base">
            <div className="bb-state">
              <span className={`bb-pill bb-pill--${state.tone}`}>{state.label}</span>
              <span>{state.text}</span>
            </div>
            <s-select label="Status" name="status" value={review.status}>
              <s-option value="published">Published</s-option>
              <s-option value="pending">Pending</s-option>
              <s-option value="rejected">Hidden</s-option>
            </s-select>
            <s-checkbox name="featured" label="Feature this review" details="Shown first, and in the carousel." defaultChecked={review.featured} />
            <s-button type="submit" disabled={busy}>
              Save
            </s-button>
            <s-text color="subdued">You can publish, hide and reply. The words stay exactly as the customer wrote them.</s-text>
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

      <s-section slot="aside" heading="Delete">
        <Form
          method="post"
          onSubmit={(e) => {
            if (!confirm("Delete this review? This can't be undone.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="intent" value="delete" />
          <s-stack direction="block" gap="base">
            <s-text color="subdued">Hiding keeps it for later. Deleting can&apos;t be undone.</s-text>
            <s-button type="submit" tone="critical" disabled={busy}>
              Delete review
            </s-button>
          </s-stack>
        </Form>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
