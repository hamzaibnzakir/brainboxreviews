import { useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, redirect, useActionData, useNavigation } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { createReview, numericId } from "../models/reviews.server";
import { clean, isEmail } from "../lib/moderation";
import { PageHero } from "../components/brand";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  return null;
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const productId = numericId(String(form.get("productId") ?? ""));
  const rating = Number(form.get("rating"));
  const body = clean(form.get("body"), 5000);
  const authorName = clean(form.get("authorName"), 80);
  const authorEmail = clean(form.get("authorEmail"), 200);
  const date = clean(form.get("date"), 20);
  const mediaUrls = clean(form.get("mediaUrls"), 4000)
    .split(/\s+/)
    .filter((u) => /^https:\/\//.test(u))
    .slice(0, 5)
    .map((url) => ({ url, type: (/\.(mp4|mov|webm)(\?|$)/i.test(url) ? "video" : "image") as "image" | "video" }));

  const errors: string[] = [];
  if (!/^\d+$/.test(productId)) errors.push("Choose a product");
  if (!(Number.isInteger(rating) && rating >= 1 && rating <= 5)) errors.push("Choose a rating");
  if (!body) errors.push("Write the review text");
  if (!authorName) errors.push("Enter the customer's name");
  if (authorEmail && !isEmail(authorEmail)) errors.push("The email isn't valid");
  const createdAt = date ? new Date(date) : undefined;
  if (createdAt && (Number.isNaN(createdAt.getTime()) || createdAt.getTime() > Date.now() + 86_400_000)) {
    errors.push("The review date isn't valid");
  }
  if (errors.length) return { errors };

  const review = await createReview({
    shop: session.shop,
    productId,
    productTitle: clean(form.get("productTitle"), 255),
    productHandle: clean(form.get("productHandle"), 255),
    rating,
    title: clean(form.get("title"), 150),
    body,
    authorName,
    authorEmail: authorEmail || null,
    source: "manual",
    status: form.get("publish") === "on" ? "published" : "pending",
    createdAt,
    mediaUrls,
  });
  return redirect(`/app/reviews/${review.id}`);
};

interface PickedProduct {
  id: string;
  title: string;
  handle: string;
}

export default function NewReview() {
  const shopify = useAppBridge();
  const result = useActionData<typeof action>();
  const nav = useNavigation();
  const [product, setProduct] = useState<PickedProduct | null>(null);

  const pick = async () => {
    const selection = (await shopify.resourcePicker({ type: "product", multiple: false })) as
      | Array<{ id: string; title: string; handle: string }>
      | undefined;
    if (selection?.[0]) setProduct({ id: selection[0].id, title: selection[0].title, handle: selection[0].handle });
  };

  return (
    <s-page heading="Add a review" inlineSize="large">
      <PageHero icon="star" eyebrow={"New review"} title={"Add a review"} accent={"by hand."} sub={"For reviews you collected elsewhere, such as email or social media."} />
      <s-link slot="breadcrumb-actions" href="/app/reviews">
        Reviews
      </s-link>
      {result?.errors && (
        <s-banner tone="critical" heading="Please fix the following">
          {result.errors.join(". ")}
        </s-banner>
      )}
      <s-section>
        <Form method="post">
          <input type="hidden" name="productId" value={product?.id ?? ""} />
          <input type="hidden" name="productTitle" value={product?.title ?? ""} />
          <input type="hidden" name="productHandle" value={product?.handle ?? ""} />
          <s-stack direction="block" gap="base">
            <s-stack direction="inline" gap="base" alignItems="center">
              <s-button onClick={pick}>{product ? "Change product" : "Choose product"}</s-button>
              {product && <s-text>{product.title}</s-text>}
            </s-stack>
            <s-select label="Rating" name="rating" value="5">
              {[5, 4, 3, 2, 1].map((n) => (
                <s-option key={n} value={String(n)}>
                  {n} stars
                </s-option>
              ))}
            </s-select>
            <s-text-field label="Title (optional)" name="title" />
            <s-text-area label="Review" name="body" rows={5} />
            <s-grid gridTemplateColumns="1fr 1fr" gap="base">
              <s-text-field label="Customer name" name="authorName" />
              <s-email-field label="Customer email (optional, never shown)" name="authorEmail" />
            </s-grid>
            <s-date-field label="Review date (optional)" name="date" />
            <s-text-area
              label="Photo or video links (optional)"
              name="mediaUrls"
              rows={2}
              details="One https:// link per line. They are copied into your Shopify Files."
            />
            <s-checkbox name="publish" label="Publish right away" defaultChecked />
            <s-paragraph>
              <s-text color="subdued">
                Only add genuine reviews you received from customers. Reviews added here are marked
                as added by you and never get a Verified buyer badge.
              </s-text>
            </s-paragraph>
            <s-stack direction="inline" gap="base">
              <s-button type="submit" variant="primary" disabled={nav.state !== "idle"}>
                Add review
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
