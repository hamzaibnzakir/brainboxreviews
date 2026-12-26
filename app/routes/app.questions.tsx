import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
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
import { Avatar, Empty } from "../components/brand";
import { timeAgo } from "../components/Stars";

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
      {!d.qaEnabled && (
        <s-banner tone="warning" heading="Q&A is turned off">
          Customers can’t ask questions right now. <s-link href="/app/settings">Turn it on in Settings</s-link>.
        </s-banner>
      )}
      <s-section padding="none">
        <div className="bb-tabs" role="tablist">
          {(
            [
              ["unanswered", "Unanswered", d.unanswered],
              ["answered", "Answered", 0],
              ["hidden", "Hidden", 0],
              ["all", "All", 0],
            ] as const
          ).map(([key, label, count]) => (
            <button key={key} type="button" role="tab" className="bb-tab" aria-selected={d.filter === key} onClick={() => go({ filter: key, page: null })}>
              {label}
              {count ? <span className="bb-count">{count}</span> : null}
            </button>
          ))}
        </div>
        {d.filter === "unanswered" && d.questions.length > 0 ? (
          <QuestionDesk questions={d.questions} waiting={d.unanswered} />
        ) : d.questions.length === 0 ? (
          <Empty icon="question" title={d.filter === "unanswered" ? "All caught up" : "No questions here"}>
            <p>{d.filter === "unanswered" ? "New questions from shoppers show up here for you to answer." : "Nothing in this list yet."}</p>
          </Empty>
        ) : (
          <div>
            {d.questions.map((q) => (
              <Thread key={q.id} q={q} />
            ))}
          </div>
        )}
        {d.pages > 1 && (
          <div className="bb-card__foot">
            <span>
              Page {d.page} of {d.pages}
            </span>
            <s-stack direction="inline" gap="small-200">
              <s-button disabled={d.page <= 1} onClick={() => go({ page: d.page - 1 })}>
                Previous
              </s-button>
              <s-button disabled={d.page >= d.pages} onClick={() => go({ page: d.page + 1 })}>
                Next
              </s-button>
            </s-stack>
          </div>
        )}
      </s-section>
    </s-page>
  );
}

type Q = ReturnType<typeof useLoaderData<typeof loader>>["questions"][number];

type Intent = "answer" | "publish" | "hide" | "delete";

/** Sends one action for a question and shows what came of it. */
function useQuestion() {
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  useEffect(() => {
    if (fetcher.data?.message) shopify.toast.show(fetcher.data.message, { isError: !fetcher.data.ok });
  }, [fetcher.data, shopify]);
  return {
    busy: fetcher.state !== "idle",
    failed: fetcher.data?.ok === false,
    send: (id: string, intent: Intent, extra: Record<string, string> = {}) => fetcher.submit({ intent, id, ...extra }, { method: "post" }),
  };
}

/** The sheet you write on. Ctrl or Cmd and Enter sends it. */
function Slip({ onSend, children }: { onSend: () => void; children: ReactNode }) {
  const el = useRef<HTMLElement>(null);
  const send = useRef(onSend);
  useEffect(() => {
    send.current = onSend;
  });
  useEffect(() => {
    const slip = el.current;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send.current();
    };
    slip?.addEventListener("keydown", key);
    return () => slip?.removeEventListener("keydown", key);
  }, []);
  return (
    <section className="bb-slip" ref={el} aria-label="Your answer">
      {children}
    </section>
  );
}

/** Unanswered questions, one at a time: read the card, write under it, and the next one comes up. */
function QuestionDesk({ questions, waiting }: { questions: Q[]; waiting: number }) {
  const { busy, failed, send } = useQuestion();
  const [done, setDone] = useState<string[]>([]);
  const [top, setTop] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);
  const [text, setText] = useState<Record<string, string>>({});
  const card = useRef<HTMLDivElement>(null);
  // The one you picked, then the rest in order, then the ones you skipped.
  const place = (q: Q) => (q.id === top ? -1 : skipped.indexOf(q.id) + 1);
  const pile = questions.filter((q) => !done.includes(q.id) || failed).sort((a, b) => place(a) - place(b));
  const open = Math.max(pile.length, waiting - (questions.length - pile.length));
  const q = pile[0];
  if (!q) {
    return (
      <Empty icon="question" title="All caught up">
        <p>New questions from shoppers show up here for you to answer.</p>
      </Empty>
    );
  }
  const answer = text[q.id] ?? "";

  const act = async (intent: Intent, extra?: Record<string, string>) => {
    if (busy) return;
    send(q.id, intent, extra);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!still) {
      const up = intent === "answer" || intent === "publish";
      await card.current?.animate([{ transform: "none", opacity: 1 }, { transform: up ? "translateY(-70px) scale(0.94)" : "translateX(-60px) rotate(-3deg)", opacity: 0 }], { duration: 300, easing: "cubic-bezier(.5,0,.75,0)" }).finished;
    }
    setDone((l) => [...l, q.id]);
  };
  const skip = () => {
    setSkipped((l) => [...l.filter((x) => x !== q.id), q.id]);
    setTop("");
  };
  const publish = () => answer.trim() && void act("answer", { answer });

  return (
    <div className="bb-desk bb-ask">
      <div className="bb-ask__main">
        <div className={`bb-ask__pile${pile.length > 2 ? " is-deep" : pile.length > 1 ? " is-two" : ""}`}>
          <div className="bb-ask__card" ref={card} key={q.id}>
            <article className="bb-sheet">
              <h2>{q.body}</h2>
              <footer>
                <Avatar name={q.asker} />
                <span>
                  <b>{q.asker}</b> asks about <b>{q.product}</b>
                  <small>
                    {timeAgo(q.createdAt)}
                    {q.email ? `, ${q.email}` : ""}
                  </small>
                </span>
              </footer>
            </article>
            <Slip onSend={publish}>
              <s-text-area
                label={`Answer ${q.asker}`}
                rows={4}
                value={answer}
                placeholder="Answer once, and every shopper on this product page can read it."
                onInput={(e: Event) => {
                  const { value } = e.currentTarget as HTMLTextAreaElement;
                  setText((t) => ({ ...t, [q.id]: value }));
                }}
              />
              <div className="bb-slip__acts">
                <s-button variant="primary" disabled={busy || !answer.trim()} onClick={publish}>
                  Publish answer
                </s-button>
                {pile.length > 1 && (
                  <s-button disabled={busy} onClick={skip}>
                    Skip for now
                  </s-button>
                )}
                <span className="bb-slip__end">
                  {q.status !== "published" && (
                    <s-button variant="tertiary" disabled={busy} onClick={() => void act("publish")}>
                      Publish without answer
                    </s-button>
                  )}
                  <s-button variant="tertiary" disabled={busy} onClick={() => void act("hide")}>
                    Hide
                  </s-button>
                  <s-button tone="critical" variant="tertiary" disabled={busy} onClick={() => confirm("Delete this question?") && void act("delete")}>
                    Delete
                  </s-button>
                </span>
              </div>
            </Slip>
          </div>
        </div>
      </div>
      <aside className="bb-ask__next">
        <h3>
          {open.toLocaleString()} question{open === 1 ? "" : "s"} without an answer
        </h3>
        <p>Publishing an answer also puts the question on the product page.<span> Ctrl or ⌘ and Enter publishes from the keyboard.</span></p>
        {pile.length > 1 && (
          <ul>
            {pile.slice(1, 6).map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => setTop(n.id)}>
                  <span>{n.body}</span>
                  <small>
                    {n.product}, {timeAgo(n.createdAt)}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

/** A question with its answer, the way they sit together on the product page. */
function Thread({ q }: { q: Q }) {
  const { busy, send } = useQuestion();
  const [answer, setAnswer] = useState(q.answer ?? "");
  const [editing, setEditing] = useState(false);
  const write = editing || !q.answer;
  return (
    <article className="bb-thread">
      <div className="bb-thread__q">
        <Avatar name={q.asker} />
        <div>
          <h3>{q.body}</h3>
          <p>
            {q.asker}
            {q.email ? ` (${q.email})` : ""}, {q.product}, {formatDate(q.createdAt)}
          </p>
        </div>
        <StatusBadge status={q.status} />
      </div>
      <div className="bb-thread__a">
        {write ? (
          <s-text-area
            label="Answer"
            labelAccessibilityVisibility="exclusive"
            rows={3}
            value={answer}
            placeholder="Write an answer. Publishing it also publishes the question."
            onInput={(e: Event) => setAnswer((e.currentTarget as HTMLTextAreaElement).value)}
          />
        ) : (
          <p>{q.answer}</p>
        )}
        <div className="bb-slip__acts">
          {write ? (
            <s-button
              variant="primary"
              disabled={busy || !answer.trim()}
              onClick={() => {
                send(q.id, "answer", { answer });
                setEditing(false);
              }}
            >
              {q.answer ? "Update answer" : "Publish answer"}
            </s-button>
          ) : (
            <s-button onClick={() => setEditing(true)}>Edit answer</s-button>
          )}
          {editing && (
            <s-button
              onClick={() => {
                setAnswer(q.answer ?? "");
                setEditing(false);
              }}
            >
              Cancel
            </s-button>
          )}
          <span className="bb-slip__end">
            {q.status !== "published" && (
              <s-button variant="tertiary" disabled={busy} onClick={() => send(q.id, "publish")}>
                {q.answer ? "Publish" : "Publish without answer"}
              </s-button>
            )}
            {q.status !== "rejected" && (
              <s-button variant="tertiary" disabled={busy} onClick={() => send(q.id, "hide")}>
                Hide
              </s-button>
            )}
            <s-button tone="critical" variant="tertiary" disabled={busy} onClick={() => confirm("Delete this question?") && send(q.id, "delete")}>
              Delete
            </s-button>
          </span>
        </div>
      </div>
    </article>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
