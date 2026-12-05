export function Stars({ rating, color = "#FFB400" }: { rating: number; color?: string }) {
  const rounded = Math.round(rating);
  return (
    <span aria-label={`${rating} out of 5 stars`} style={{ color, letterSpacing: 1, whiteSpace: "nowrap" }}>
      {"★".repeat(rounded)}
      <span style={{ color: "#c9c9c9" }}>{"★".repeat(5 - rounded)}</span>
    </span>
  );
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
