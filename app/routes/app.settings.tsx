import { useEffect } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getSettings } from "../models/shop.server";
import { clean, isEmail } from "../lib/moderation";
import { FREE_DAILY_EMAILS, isPro } from "../lib/plans";
import { PageHero } from "../components/brand";
import { ProChip, ProUpsell } from "../components/pro";
import { QuestionsEditor } from "../components/questions-editor";
import { parseQuestions } from "../lib/review-questions";
import { aiConfigured } from "../lib/ai.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const s = await getSettings(session.shop);
  return { s, pro: isPro(s.plan), questions: parseQuestions(s.formQuestions), aiReady: aiConfigured() };
};

const int = (v: FormDataEntryValue | null, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && String(v ?? "") !== "" ? Math.min(max, Math.max(min, n)) : fallback;
};
const color = (v: FormDataEntryValue | null, fallback: string) =>
  /^#[0-9a-fA-F]{6}$/.test(String(v ?? "")) ? String(v) : fallback;
const on = (form: FormData, name: string) => form.get(name) === "on";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const current = await getSettings(session.shop);
  const form = await request.formData();
  const replyTo = clean(form.get("emailReplyTo"), 200);
  const alertEmail = clean(form.get("alertEmail"), 200);
  const errors: string[] = [];
  if (replyTo && !isEmail(replyTo)) errors.push("Reply-to email isn't valid");
  if (alertEmail && !isEmail(alertEmail)) errors.push("Alert email isn't valid");
  if (errors.length) return { ok: false, message: errors.join(". ") };

  const rewardType = form.get("rewardType") === "fixed" ? "fixed" : "percentage";
  const trigger = String(form.get("rewardTrigger"));
  const pro = isPro(current.plan);
  // Pro-only settings keep their saved value on the Free plan.
  const formQuestions = pro ? JSON.stringify(parseQuestions(String(form.get("formQuestions") ?? "[]"))) : current.formQuestions;

  await db.shopSettings.update({
    where: { shop: session.shop },
    data: {
      autoPublish: on(form, "autoPublish"),
      autoPublishMinRating: int(form.get("autoPublishMinRating"), 1, 5, current.autoPublishMinRating),
      profanityFilter: on(form, "profanityFilter"),

      requestsEnabled: on(form, "requestsEnabled"),
      requestDelayDays: int(form.get("requestDelayDays"), 0, 90, current.requestDelayDays),
      reminderEnabled: on(form, "reminderEnabled"),
      reminderDelayDays: int(form.get("reminderDelayDays"), 1, 60, current.reminderDelayDays),
      emailSenderName: clean(form.get("emailSenderName"), 70) || null,
      emailReplyTo: replyTo || null,
      emailSubject: clean(form.get("emailSubject"), 150) || current.emailSubject,
      emailHeading: clean(form.get("emailHeading"), 150) || current.emailHeading,
      emailBody: clean(form.get("emailBody"), 1500) || current.emailBody,

      rewardEnabled: on(form, "rewardEnabled"),
      rewardTrigger: ["any", "media", "video"].includes(trigger) ? trigger : "media",
      rewardType,
      rewardValue: Math.min(rewardType === "percentage" ? 100 : 10_000, Math.max(1, Number(form.get("rewardValue")) || 10)),
      rewardExpiryDays: int(form.get("rewardExpiryDays"), 1, 365, current.rewardExpiryDays),

      alertsEnabled: on(form, "alertsEnabled"),
      alertEmail: alertEmail || null,
      alertMaxRating: int(form.get("alertMaxRating"), 1, 5, current.alertMaxRating),
      alertOnQuestion: on(form, "alertOnQuestion"),

      qaEnabled: on(form, "qaEnabled"),
      qaAutoPublish: on(form, "qaAutoPublish"),

      starColor: color(form.get("starColor"), current.starColor),
      accentColor: color(form.get("accentColor"), current.accentColor),
      widgetHeading: clean(form.get("widgetHeading"), 80) || current.widgetHeading,
      reviewsPerPage: int(form.get("reviewsPerPage"), 3, 30, current.reviewsPerPage),

      checkoutPrompt: on(form, "checkoutPrompt"),
      formQuestions,
      aiSummaries: pro ? on(form, "aiSummaries") : current.aiSummaries,
    },
  });
  return { ok: true, message: "Settings saved" };
};

export default function SettingsPage() {
  const { s, pro, questions, aiReady } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const nav = useNavigation();
  const shopify = useAppBridge();

  useEffect(() => {
    if (result?.message) shopify.toast.show(result.message, { isError: !result.ok });
  }, [result, shopify]);

  return (
    <s-page heading="Settings" inlineSize="large">
      <PageHero icon="settings" eyebrow={"Settings"} title={"Make it"} accent={"yours."} sub={"Emails, rewards, moderation and how the widgets look on your store."} />
      <Form method="post">
        <s-stack direction="block" gap="base">
          <s-section heading="Moderation">
            <s-stack direction="block" gap="base">
              <s-checkbox name="autoPublish" label="Publish new reviews automatically" defaultChecked={s.autoPublish} />
              <s-select
                label="Only auto-publish reviews rated"
                name="autoPublishMinRating"
                value={String(s.autoPublishMinRating)}
                details="Lower ratings wait in Pending so you can reply first."
              >
                <s-option value="1">1 star and up (everything)</s-option>
                <s-option value="2">2 stars and up</s-option>
                <s-option value="3">3 stars and up</s-option>
                <s-option value="4">4 stars and up</s-option>
                <s-option value="5">5 stars only</s-option>
              </s-select>
              <s-checkbox
                name="profanityFilter"
                label="Hold reviews with profanity or spam links for approval"
                defaultChecked={s.profanityFilter}
              />
            </s-stack>
          </s-section>

          <s-section heading="Review request emails">
            <div id="emails" />
            <s-stack direction="block" gap="base">
              {!pro && (
                <s-banner tone="info">
                  Free plan: {FREE_DAILY_EMAILS} review request emails per day; any extra go out the next day. <s-link href="/app/plans">Pro</s-link> has no daily limit.
                </s-banner>
              )}
              <s-checkbox name="requestsEnabled" label="Email customers after their order is fulfilled" defaultChecked={s.requestsEnabled} />
              <s-grid gridTemplateColumns="1fr 1fr" gap="base">
                <s-number-field label="Days after fulfillment" name="requestDelayDays" defaultValue={String(s.requestDelayDays)} min={0} max={90} />
                <s-number-field label="Reminder after (days)" name="reminderDelayDays" defaultValue={String(s.reminderDelayDays)} min={1} max={60} />
              </s-grid>
              <s-checkbox name="reminderEnabled" label="Send one reminder if they haven't reviewed" defaultChecked={s.reminderEnabled} />
              <s-checkbox
                name="checkoutPrompt"
                label="Ask for a review on the thank-you and order status pages"
                defaultChecked={s.checkoutPrompt}
                details="Add the BrainBox block in Settings > Checkout > Customize (Thank you and Order status pages). Shoppers can review as soon as their order arrives."
              />
              <s-grid gridTemplateColumns="1fr 1fr" gap="base">
                <s-text-field label="Sender name" name="emailSenderName" defaultValue={s.emailSenderName ?? ""} placeholder={s.shopName ?? "Your store"} />
                <s-email-field label="Reply-to email" name="emailReplyTo" defaultValue={s.emailReplyTo ?? ""} placeholder={s.shopEmail ?? ""} />
              </s-grid>
              <s-text-field label="Subject" name="emailSubject" defaultValue={s.emailSubject} />
              <s-text-field label="Heading" name="emailHeading" defaultValue={s.emailHeading} />
              <s-text-area
                label="Message"
                name="emailBody"
                rows={4}
                defaultValue={s.emailBody}
                details="You can use {customer_name}, {shop_name} and {order_name}."
              />
            </s-stack>
          </s-section>

          <s-section heading="Thank-you discount">
            <s-stack direction="block" gap="base">
              <s-checkbox
                name="rewardEnabled"
                label="Give customers a one-time discount code after they leave a review"
                defaultChecked={s.rewardEnabled}
              />
              <s-grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap="base">
                <s-select label="Who gets it" name="rewardTrigger" value={s.rewardTrigger}>
                  <s-option value="any">Every review</s-option>
                  <s-option value="media">Reviews with a photo or video</s-option>
                  <s-option value="video">Reviews with a video</s-option>
                </s-select>
                <s-select label="Discount type" name="rewardType" value={s.rewardType}>
                  <s-option value="percentage">Percentage off</s-option>
                  <s-option value="fixed">Fixed amount off ({s.currencyCode})</s-option>
                </s-select>
                <s-number-field label="Amount" name="rewardValue" defaultValue={String(s.rewardValue)} min={1} />
                <s-number-field label="Valid for (days)" name="rewardExpiryDays" defaultValue={String(s.rewardExpiryDays)} min={1} max={365} />
              </s-grid>
              <s-text color="subdued">
                Codes are single-use, created in Shopify Discounts, and given once per customer email.
              </s-text>
            </s-stack>
          </s-section>

          <s-section heading="Custom review questions">
            <s-stack direction="block" gap="base">
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-text>Ask about fit, size, quality and more. Answers show on each review and as a summary above your reviews.</s-text>
                <ProChip />
              </s-stack>
              {!pro && <ProUpsell feature="reviewQuestions" />}
              <QuestionsEditor initial={questions} disabled={!pro} />
            </s-stack>
          </s-section>

          <s-section heading="AI review summaries">
            <s-stack direction="block" gap="base">
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-text>A short &quot;Customers say&quot; summary above the reviews of products with 3 or more reviews, refreshed as new reviews arrive.</s-text>
                <ProChip />
                {!aiReady && <s-badge tone="info">Coming soon</s-badge>}
              </s-stack>
              {!aiReady ? (
                <s-text color="subdued">AI summaries and AI reply drafts are coming soon to Pro.</s-text>
              ) : pro ? (
                <s-checkbox name="aiSummaries" label="Show AI summaries on product pages" defaultChecked={s.aiSummaries} />
              ) : (
                <ProUpsell feature="ai" />
              )}
            </s-stack>
          </s-section>

          <s-section heading="Questions & answers">
            <s-stack direction="block" gap="base">
              <s-checkbox name="qaEnabled" label="Let shoppers ask questions on product pages" defaultChecked={s.qaEnabled} />
              <s-checkbox
                name="qaAutoPublish"
                label="Show new questions before they're answered"
                defaultChecked={s.qaAutoPublish}
                details="Off: questions appear once you answer them."
              />
            </s-stack>
          </s-section>

          <s-section heading="Alerts to you">
            <s-stack direction="block" gap="base">
              <s-checkbox name="alertsEnabled" label="Email me about new reviews and questions" defaultChecked={s.alertsEnabled} />
              <s-grid gridTemplateColumns="1fr 1fr" gap="base">
                <s-email-field label="Send alerts to" name="alertEmail" defaultValue={s.alertEmail ?? ""} placeholder={s.shopEmail ?? ""} />
                <s-select label="Alert me for reviews rated" name="alertMaxRating" value={String(s.alertMaxRating)}>
                  <s-option value="2">2 stars or lower</s-option>
                  <s-option value="3">3 stars or lower</s-option>
                  <s-option value="4">4 stars or lower</s-option>
                  <s-option value="5">Every review</s-option>
                </s-select>
              </s-grid>
              <s-checkbox name="alertOnQuestion" label="Alert me about new questions" defaultChecked={s.alertOnQuestion} />
            </s-stack>
          </s-section>

          <s-section heading="Widget look">
            <s-stack direction="block" gap="base">
              <s-grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap="base">
                <s-color-field label="Star color" name="starColor" defaultValue={s.starColor} />
                <s-color-field label="Button color" name="accentColor" defaultValue={s.accentColor} />
                <s-text-field label="Widget heading" name="widgetHeading" defaultValue={s.widgetHeading} />
                <s-number-field label="Reviews per page" name="reviewsPerPage" defaultValue={String(s.reviewsPerPage)} min={3} max={30} />
              </s-grid>
              <s-text color="subdued">
                Each widget can also be styled in your theme editor. Widget text is translated automatically into
                English, French, Spanish, German, Italian, Portuguese and Dutch to match your store’s language, and
                headings can be changed per widget in the theme editor.
              </s-text>
            </s-stack>
          </s-section>

          <s-stack direction="inline" gap="base">
            <s-button type="submit" variant="primary" disabled={nav.state !== "idle"}>
              Save settings
            </s-button>
          </s-stack>
        </s-stack>
      </Form>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
