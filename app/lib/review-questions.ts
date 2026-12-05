// Extra questions shoppers answer in the review form (Pro), e.g. "Fit: runs small ... runs large"
// or "Size bought: S / M / L". Answers show on each review and as a summary above the reviews.

export const MAX_QUESTIONS = 5;
export const MAX_OPTIONS = 8;

export type ReviewQuestion =
  | { id: string; label: string; type: "scale"; low: string; high: string }
  | { id: string; label: string; type: "choice"; options: string[] };

const cut = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function parseQuestions(json: string | null | undefined): ReviewQuestion[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json || "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const out: ReviewQuestion[] = [];
  for (const q of raw.slice(0, MAX_QUESTIONS)) {
    if (!q || typeof q !== "object") continue;
    const r = q as Record<string, unknown>;
    const id = cut(r.id, 20).replace(/[^a-z0-9_]/gi, "");
    const label = cut(r.label, 40);
    if (!id || !label) continue;
    if (r.type === "scale") {
      out.push({ id, label, type: "scale", low: cut(r.low, 30) || "Low", high: cut(r.high, 30) || "High" });
    } else if (r.type === "choice" && Array.isArray(r.options)) {
      const options = [...new Set(r.options.map((o) => cut(o, 30)).filter(Boolean))].slice(0, MAX_OPTIONS);
      if (options.length >= 2) out.push({ id, label, type: "choice", options });
    }
  }
  return out;
}

/** Ready-made questions merchants can add with one click. */
type Preset<T> = T extends unknown ? Omit<T, "id"> : never;
export const QUESTION_PRESETS: Array<Preset<ReviewQuestion>> = [
  { label: "Fit", type: "scale", low: "Runs small", high: "Runs large" },
  { label: "Quality", type: "scale", low: "Poor", high: "Excellent" },
  { label: "Value for money", type: "scale", low: "Poor", high: "Great" },
  { label: "Comfort", type: "scale", low: "Uncomfortable", high: "Very comfortable" },
  { label: "Size bought", type: "choice", options: ["XS", "S", "M", "L", "XL", "XXL"] },
];

/** Validated answers from a submitted review form (fields named q_<id>). */
export function readAnswers(questions: ReviewQuestion[], get: (name: string) => unknown) {
  const answers: Record<string, string | number> = {};
  for (const q of questions) {
    const v = cut(get(`q_${q.id}`), 40);
    if (!v) continue;
    if (q.type === "scale") {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= 5) answers[q.id] = n;
    } else if (q.options.includes(v)) {
      answers[q.id] = v;
    }
  }
  return Object.keys(answers).length ? answers : null;
}

export function parseAnswers(json: string | null | undefined): Record<string, string | number> {
  if (!json) return {};
  try {
    const v = JSON.parse(json);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string | number>) : {};
  } catch {
    return {};
  }
}

/** Averages for scales and counts for choices, for the summary above the reviews. */
export function summarizeAnswers(questions: ReviewQuestion[], rows: Array<string | null>) {
  const answers = rows.map(parseAnswers);
  return questions
    .map((q) => {
      if (q.type === "scale") {
        const values = answers.map((a) => Number(a[q.id])).filter((n) => n >= 1 && n <= 5);
        if (!values.length) return null;
        return { id: q.id, label: q.label, type: "scale" as const, low: q.low, high: q.high, average: Math.round((values.reduce((s, n) => s + n, 0) / values.length) * 10) / 10, count: values.length };
      }
      const counts: Record<string, number> = Object.fromEntries(q.options.map((o) => [o, 0]));
      let total = 0;
      for (const a of answers) {
        const v = a[q.id];
        if (typeof v === "string" && v in counts) {
          counts[v]++;
          total++;
        }
      }
      if (!total) return null;
      return { id: q.id, label: q.label, type: "choice" as const, counts, count: total };
    })
    .filter(Boolean);
}
