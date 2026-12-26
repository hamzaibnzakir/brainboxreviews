import { reviewGoal } from "./goal";

export interface HistoryRow {
  id: string;
  rating: number;
  createdAt: Date;
}
/** The published reviews of a store as the star shows them: oldest first, from its feet up. */
export interface ReviewHistory {
  count: number;
  goal: number;
  /** One digit per review. Stores with more than MAX reviews get one per group of neighbours. */
  ratings: string;
  /** When each of them was written, in days since 1970. */
  days: number[];
  photos: Array<{ rank: number; url: string }>;
}
const MAX = 600;

/**
 * `rows` are the newest published reviews, newest first. `count` is how many there are in all,
 * which can be more than `rows` holds; the oldest known rating then stands in for older ones.
 */
export function packHistory(rows: HistoryRow[], count: number, photos: Array<{ id: string; url: string }> = []): ReviewHistory {
  const known = [...rows].reverse();
  const missing = Math.max(0, count - known.length);
  const total = missing + known.length;
  const at = (rank: number) => known[Math.max(0, rank - missing)];
  const n = Math.min(MAX, total);
  let ratings = "";
  const days: number[] = [];
  for (let i = 0; i < n; i++) {
    const from = Math.floor((i * total) / n);
    const to = Math.max(from + 1, Math.floor(((i + 1) * total) / n));
    let sum = 0;
    for (let r = from; r < to; r++) sum += at(r).rating;
    ratings += Math.round(sum / (to - from));
    days.push(Math.floor(at(to - 1).createdAt.getTime() / 86_400_000));
  }
  const place = new Map(known.map((r, i) => [r.id, i + missing]));
  return {
    count: total,
    goal: reviewGoal(total).next,
    ratings,
    days,
    photos: photos.flatMap((p) => (place.has(p.id) ? [{ rank: place.get(p.id)!, url: p.url }] : [])),
  };
}

/** The entry of a packed history that holds the review at this place in line. */
export function entryAt(h: ReviewHistory, rank: number) {
  const i = Math.min(h.days.length - 1, Math.floor(((rank + 0.5) * h.days.length) / h.count));
  return { rating: Number(h.ratings[i]), date: new Date(h.days[i] * 86_400_000), several: h.count > h.days.length };
}
