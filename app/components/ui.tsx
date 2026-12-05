import { Stars, formatDate } from "./Stars";

export { Stars, formatDate };

const STATUS_TONE = {
  published: "success",
  pending: "warning",
  rejected: "critical",
} as const;

const STATUS_LABEL: Record<string, string> = {
  published: "Published",
  pending: "Pending",
  rejected: "Hidden",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <s-badge tone={STATUS_TONE[status as keyof typeof STATUS_TONE] ?? "neutral"}>
      {STATUS_LABEL[status] ?? status}
    </s-badge>
  );
}

const REQUEST_TONE: Record<string, "success" | "info" | "warning" | "critical" | "neutral"> = {
  scheduled: "info",
  sending: "info",
  sent: "success",
  reminded: "success",
  completed: "success",
  cancelled: "neutral",
  skipped: "warning",
  failed: "critical",
};

export function RequestBadge({ status }: { status: string }) {
  const label = status === "completed" ? "Reviewed" : status[0].toUpperCase() + status.slice(1);
  return <s-badge tone={REQUEST_TONE[status] ?? "neutral"}>{label}</s-badge>;
}

/** Build a URL keeping the current query string but changing some params. */
export function withParams(search: string, changes: Record<string, string | number | null>) {
  const params = new URLSearchParams(search);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === "") params.delete(k);
    else params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}
