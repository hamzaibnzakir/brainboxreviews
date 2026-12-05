import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useLocation, useNavigate } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { answerQuestion, deleteQuestions, setQuestionStatus } from "../models/questions.server";
import { getSettings } from "../models/shop.server";
import { clean } from "../lib/moderation";
import { StatusBadge, formatDate, withParams } from "../components/ui";
import { PageHero } from "../components/brand";

const PER_PAGE = 20;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const filter = url.searchParams.get("filter") ?? "unanswered";
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const where = {
    shop: session.shop,
    ...(filter === "unanswered" ? { answer: null, status: { not: "rejected" } } : {}),
    ...(filter === "answered" ? { answer: { not: null } } : {}),
    ...(filter === "hidden" ? { status: "rejected" } : {}),
  };
  const [total, rows, unanswered, settings] = await Promise.all([
    db.question.count({ where }),
    db.question.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    db.question.count({ where: { shop: session.shop, answer: null, status: { not: "rejected" } } }),
    getSettings(session.shop),
  ]);
  return {
    filter,
    page,
    pages: Math.max(1, Math.ceil(total / PER_PAGE)),
    unanswered,
    qaEnabled: settings.qaEnabled,
    questions: rows.map((q) => ({
      id: q.id,
      body: q.body,
      answer: q.answer,
      asker: q.askerName,
      email: q.askerEmail,
      product: q.productTitle,
      status: q.status,
      createdAt: q.createdAt.toISOString(),
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const id = String(form.get("id"));
  switch (intent) {
    case "answer":
      await answerQuestion(session.shop, id, clean(form.get("answer"), 3000));
      return { ok: true, message: "Answer published" };
    case "publish":
      await setQuestionStatus(session.shop, [id], "published");
      return { ok: true, message: "Question published" };
    case "hide":
      await setQuestionStatus(session.shop, [id], "rejected");
      return { ok: true, message: "Question hidden" };
    case "delete":
      await deleteQuestions(session.shop, [id]);
      return { ok: true, message: "Question deleted" };
  }
  return { ok: false, message: "Unknown action" };
};

export default function QuestionsPage() {
  const d = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const location = useLocation();
  const go = (changes: Record<string, string | number | null>) =>
    navigate(`/app/questions${withParams(location.search, changes)}`);

  return (
    <s-page heading="Questions & answers" inlineSize="large">
      <PageHero icon="chat" eyebrow={"Q&A"} title={"Answer once,"} accent={"convince everyone."} sub={"Questions shoppers ask on your product pages. Published answers show for every visitor."} />
      {!d.qaEnabled && (
        <s-banner tone="warning" heading="Q&A is turned off">
          Customers can’t ask questions right now. <s-link href="/app/settings">Turn it on in Settings</s-link>.
        </s-banner>
      )}
      <s-section>
        <s-stack direction="block" gap="base">
          <s-stack direction="inline" gap="small-200">
            {[
              ["unanswered", `Unanswered${d.unanswered ? ` (${d.unanswered})` : ""}`],
              ["answered", "Answered"],
              ["hidden", "Hidden"],
              ["all", "All"],
            ].map(([key, label]) => (
              <s-button
                key={key}
                variant={d.filter === key ? "primary" : "secondary"}
                onClick={() => go({ filter: key, page: null })}
              >
                {label}
              </s-button>
            ))}
          </s-stack>

          {d.questions.length === 0 && <s-paragraph>No questions here.</s-paragraph>}
          {d.questions.map((q) => (
            <QuestionCard key={q.id} q={q} />
          ))}

          {d.pages > 1 && (
            <s-stack direction="inline" gap="base" alignItems="center">
              <s-button disabled={d.page <= 1} onClick={() => go({ page: d.page - 1 })}>
                Previous
              </s-button>
              <s-text>
                Page {d.page} of {d.pages}
              </s-text>
              <s-button disabled={d.page >= d.pages} onClick={() => go({ page: d.page + 1 })}>
                Next
              </s-button>
            </s-stack>
          )}
        </s-stack>
      </s-section>
    </s-page>
  );
}

type Q = ReturnType<typeof useLoaderData<typeof loader>>["questions"][number];

function QuestionCard({ q }: { q: Q }) {
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const [answer, setAnswer] = useState(q.answer ?? "");
  const busy = fetcher.state !== "idle";

  useEffect(() => {
    if (fetcher.data?.message) shopify.toast.show(fetcher.data.message, { isError: !fetcher.data.ok });
  }, [fetcher.data, shopify]);

  const send = (intent: string, extra: Record<string, string> = {}) =>
    fetcher.submit({ intent, id: q.id, ...extra }, { method: "post" });

  return (
    <s-box padding="base" borderWidth="base" borderRadius="base">
      <s-stack direction="block" gap="small-200">
        <s-stack direction="inline" gap="base" alignItems="center">
          <s-text type="strong">{q.product}</s-text>
          <StatusBadge status={q.status} />
          <s-text color="subdued">
            {q.asker}
            {q.email ? ` (${q.email})` : ""} · {formatDate(q.createdAt)}
          </s-text>
        </s-stack>
        <s-paragraph>{q.body}</s-paragraph>
        <s-text-area
          label="Answer"
          labelAccessibilityVisibility="exclusive"
          rows={3}
          value={answer}
          placeholder="Write an answer. Publishing the answer also publishes the question."
          onInput={(e) => setAnswer(e.currentTarget.value)}
        />
        <s-stack direction="inline" gap="small-200">
          <s-button variant="primary" disabled={busy || !answer.trim()} onClick={() => send("answer", { answer })}>
            {q.answer ? "Update answer" : "Publish answer"}
          </s-button>
          {q.status !== "published" && (
            <s-button disabled={busy} onClick={() => send("publish")}>
              Publish without answer
            </s-button>
          )}
          {q.status !== "rejected" && (
            <s-button disabled={busy} onClick={() => send("hide")}>
              Hide
            </s-button>
          )}
          <s-button
            tone="critical"
            variant="tertiary"
            disabled={busy}
            onClick={() => confirm("Delete this question?") && send("delete")}
          >
            Delete
          </s-button>
        </s-stack>
      </s-stack>
    </s-box>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
