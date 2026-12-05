import { Icon } from "./brand";
import { useState } from "react";
import { MAX_OPTIONS, MAX_QUESTIONS, QUESTION_PRESETS, type ReviewQuestion } from "../lib/review-questions";

type Editable = { id: string; label: string; type: "scale" | "choice"; low: string; high: string; options: string };

function toEditable(q: ReviewQuestion): Editable {
  return q.type === "scale"
    ? { id: q.id, label: q.label, type: "scale", low: q.low, high: q.high, options: "" }
    : { id: q.id, label: q.label, type: "choice", low: "", high: "", options: q.options.join(", ") };
}

function toQuestion(e: Editable): ReviewQuestion {
  return e.type === "scale"
    ? { id: e.id, label: e.label.trim(), type: "scale", low: e.low.trim(), high: e.high.trim() }
    : {
        id: e.id,
        label: e.label.trim(),
        type: "choice",
        options: e.options
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean)
          .slice(0, MAX_OPTIONS),
      };
}

/** Answers are stored by id, so ids never change once a question exists. */
function newId(label: string) {
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 12) || "q";
  return `${slug}_${Math.random().toString(36).slice(2, 6)}`;
}

const val = (e: Event) => (e.currentTarget as HTMLInputElement).value;

/** Editor for the custom review questions; posts them as JSON in the `formQuestions` field. */
export function QuestionsEditor({ initial, disabled }: { initial: ReviewQuestion[]; disabled?: boolean }) {
  const [items, setItems] = useState<Editable[]>(initial.map(toEditable));
  const set = (i: number, patch: Partial<Editable>) => setItems(items.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const add = (preset?: (typeof QUESTION_PRESETS)[number]) => {
    if (items.length >= MAX_QUESTIONS) return;
    const base = preset ?? { label: "", type: "scale" as const, low: "Poor", high: "Excellent" };
    setItems([...items, toEditable({ ...base, id: newId(base.label) } as ReviewQuestion)]);
  };
  const used = new Set(items.map((q) => q.label.toLowerCase()));

  return (
    <s-stack direction="block" gap="base">
      <input type="hidden" name="formQuestions" value={JSON.stringify(items.map(toQuestion).filter((q) => q.label))} />
      {items.length === 0 && <p className="bb-note">No questions yet. Shoppers only rate and write.</p>}
      {items.map((q, i) => (
        <div key={q.id} className="bb-qcard">
          <div className="bb-qcard__head">
            <span>Question {i + 1}</span>
            {!disabled && (
              <button type="button" className="bb-link" onClick={() => setItems(items.filter((_, j) => j !== i))}>
                Remove
              </button>
            )}
          </div>
          <s-grid gridTemplateColumns="2fr 1fr" gap="base">
            <s-text-field label="Question" value={q.label} disabled={disabled} placeholder="Fit" onInput={(e: Event) => set(i, { label: val(e) })} />
            <s-select label="Answer type" value={q.type} disabled={disabled} onChange={(e: Event) => set(i, { type: val(e) === "choice" ? "choice" : "scale" })}>
              <s-option value="scale">Scale 1 to 5</s-option>
              <s-option value="choice">Pick one option</s-option>
            </s-select>
          </s-grid>
          {q.type === "scale" ? (
            <s-grid gridTemplateColumns="1fr 1fr" gap="base">
              <s-text-field label="Label for 1" value={q.low} disabled={disabled} placeholder="Runs small" onInput={(e: Event) => set(i, { low: val(e) })} />
              <s-text-field label="Label for 5" value={q.high} disabled={disabled} placeholder="Runs large" onInput={(e: Event) => set(i, { high: val(e) })} />
            </s-grid>
          ) : (
            <s-text-field
              label="Options, separated by commas"
              value={q.options}
              disabled={disabled}
              placeholder="S, M, L, XL"
              details={`2 to ${MAX_OPTIONS} options.`}
              onInput={(e: Event) => set(i, { options: val(e) })}
            />
          )}
        </div>
      ))}
      {!disabled && items.length < MAX_QUESTIONS && (
        <div className="bb-chips">
          <button type="button" className="bb-chipbtn" onClick={() => add()}>
            <Icon name="plus" size={14} /> Custom question
          </button>
          {QUESTION_PRESETS.filter((p) => !used.has(p.label.toLowerCase())).map((p) => (
            <button key={p.label} type="button" className="bb-chipbtn" onClick={() => add(p)}>
              <Icon name="plus" size={14} /> {p.label}
            </button>
          ))}
        </div>
      )}
    </s-stack>
  );
}
