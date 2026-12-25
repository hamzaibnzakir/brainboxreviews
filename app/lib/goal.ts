const GOALS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10_000, 25_000, 50_000, 100_000];

/** The next round number of published reviews, and how far along the store is (0 to 1). */
export function reviewGoal(count: number) {
  const next = GOALS.find((g) => g > count) ?? Math.ceil((count + 1) / 100_000) * 100_000;
  return { next, left: next - count, level: count / next };
}
