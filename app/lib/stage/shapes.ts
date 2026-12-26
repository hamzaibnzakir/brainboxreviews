/**
 * Shapes for the 3D stage. Every object (star, parcel, envelope) is a few flat faces, and each
 * face is laid with small review cards in level rows. Cards that reach an edge are trimmed to it,
 * like paper cut with a knife, so outlines stay crisp. Object space is roughly [-1, 1].
 */
export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];
let seed = 7;
export function reseed(n: number) {
  seed = n;
}
export function rnd() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
export const rr = (a: number, b: number) => a + (b - a) * rnd();
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export function norm(v: Vec3): Vec3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function qmul(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
const qaxis = (x: number, y: number, z: number, a: number): Quat => {
  const s = Math.sin(a / 2);
  return [x * s, y * s, z * s, Math.cos(a / 2)];
};
export const qeuler = (x: number, y: number, z: number) => qmul(qaxis(0, 0, 1, z), qmul(qaxis(0, 1, 0, y), qaxis(1, 0, 0, x)));
export function qrot(q: Quat, v: Vec3): Vec3 {
  const u: Vec3 = [q[0], q[1], q[2]];
  const c = cross(u, v);
  const d = cross(u, [c[0] + q[3] * v[0], c[1] + q[3] * v[1], c[2] + q[3] * v[2]]);
  return [v[0] + 2 * d[0], v[1] + 2 * d[1], v[2] + 2 * d[2]];
}
export function qrandom(): Quat {
  const q: Quat = [rr(-1, 1), rr(-1, 1), rr(-1, 1), rr(-1, 1)];
  const l = Math.hypot(...q) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Rotation that points a card's face along `normal`, with `up` as its top edge. */
function qlook(normal: Vec3, up: Vec3): Quat {
  const n = norm(normal);
  let x = cross(up, n);
  if (Math.hypot(...x) < 1e-3) x = cross([0, 0, -1], n);
  x = norm(x);
  const y = cross(n, x);
  const t = x[0] + y[1] + n[2];
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    return [(y[2] - n[1]) / s, (n[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  }
  if (x[0] > y[1] && x[0] > n[2]) {
    const s = Math.sqrt(1 + x[0] - y[1] - n[2]) * 2;
    return [s / 4, (y[0] + x[1]) / s, (n[0] + x[2]) / s, (y[2] - n[1]) / s];
  }
  if (y[1] > n[2]) {
    const s = Math.sqrt(1 + y[1] - x[0] - n[2]) * 2;
    return [(y[0] + x[1]) / s, s / 4, (n[1] + y[2]) / s, (n[0] - x[2]) / s];
  }
  const s = Math.sqrt(1 + n[2] - x[0] - y[1]) * 2;
  return [(n[0] + x[2]) / s, (n[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}

/** Corners per card. Trimmed cards have fewer, and repeat the last one. */
export const CORNERS = 10;
type P2 = [number, number];

export interface CardPose {
  p: Vec3;
  q: Quat;
  /** Card scale. 1 is 0.15 x 0.10 units. */
  s: number;
  kind: number;
  /** Outline in half-card units, so a whole card runs from -1 to 1. */
  poly: number[];
  /** Share of a whole card that is left after trimming. */
  area: number;
}
/** Card kinds. 0 to 5 are ratings in the star; these two are plain stock. */
export const PAPER = 10;
export const IRIS = 11;

const size = (poly: P2[]) => Math.abs(poly.reduce((t, [x, y], i) => t + x * poly[(i + 1) % poly.length][1] - y * poly[(i + 1) % poly.length][0], 0)) / 2;

/** Keeps the part of a polygon that lies left of the line from a to b. */
function trim(poly: P2[], a: P2, b: P2, gap: number): P2[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const side = (p: P2) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / len - gap;
  const out: P2[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const dp = side(p);
    const dq = side(q);
    if (dp >= 0) out.push(p);
    if (dp >= 0 !== dq >= 0) out.push([p[0] + ((q[0] - p[0]) * dp) / (dp - dq), p[1] + ((q[1] - p[1]) * dp) / (dp - dq)]);
  });
  return out;
}

const box = (w: number, h: number, c: number): P2[] => [
  [c - w, -h], [w - c, -h], [w, c - h], [w, h - c], [w - c, h], [c - w, h], [-w, h - c], [-w, c - h],
];
export const WHOLE = box(1, 1, 0.12).flat();

interface FaceOptions {
  up?: Vec3;
  kind?: number | ((x: number, y: number) => number);
  /** Space between cards. */
  gap?: number;
  lift?: number;
  shift?: number;
}
/** Lays one flat, convex face (corners counter-clockwise from outside) with rows of cards. */
function face(corners: Vec3[], step: number, o: FaceOptions = {}): CardPose[] {
  const up = o.up ?? [0, 1, 0];
  const [A, B, C] = corners;
  const n = norm(cross([B[0] - A[0], B[1] - A[1], B[2] - A[2]], [C[0] - A[0], C[1] - A[1], C[2] - A[2]]));
  const u = norm(cross(up, n));
  const v = cross(n, u);
  const flat = corners.map((c): P2 => [dot(c, u), dot(c, v)]);
  const depth = dot(A, n);
  // Rows are level: they sit at the same height on every face, so they run around the object.
  const slope = dot(v, up);
  const base = depth * dot(n, up);
  const ch = (0.1 * step) / slope;
  const cw = 0.15 * step;
  const gap = o.gap ?? 0.007;
  const turn = qlook(n, up);
  const ys = flat.map((c) => c[1]);
  const xs = flat.map((c) => c[0]);
  const out: CardPose[] = [];
  for (let r = Math.floor((Math.min(...ys) * slope + base) / (0.1 * step)); r <= Math.ceil((Math.max(...ys) * slope + base) / (0.1 * step)); r++) {
    const y = ((r + 0.5) * 0.1 * step - base) / slope;
    const off = (r % 2 ? 0.5 : 0) + (o.shift ?? 0);
    for (let c = Math.floor(Math.min(...xs) / cw - off - 1); c <= Math.max(...xs) / cw - off + 1; c++) {
      const x = (c + off + 0.5) * cw;
      let poly = box(cw / 2 - gap / 2, ch / 2 - gap / 2, gap < 0.005 ? 0.004 : 0.012).map(([a, b]): P2 => [a + x, b + y]);
      flat.forEach((a, i) => {
        poly = trim(poly, a, flat[(i + 1) % flat.length], gap / 2);
      });
      const area = poly.length > 2 ? size(poly) / (cw * ch) : 0;
      if (area < 0.025) continue;
      while (poly.length > CORNERS) {
        const d = poly.map((p, i) => Math.hypot(p[0] - poly[(i + 1) % poly.length][0], p[1] - poly[(i + 1) % poly.length][1]));
        poly.splice(d.indexOf(Math.min(...d)), 1);
      }
      while (poly.length < CORNERS) poly.push(poly[poly.length - 1]);
      const lift = 0.006 + rnd() * (o.lift ?? 0.024);
      out.push({
        p: [0, 1, 2].map((i) => u[i] * x + v[i] * y + n[i] * (depth + lift)) as Vec3,
        // Leaning in at the top, like roof tiles, so every card drops a shadow on the one below.
        q: qmul(turn, qeuler(-0.05 - rnd() * 0.05, rr(-0.03, 0.03), 0)),
        s: step,
        kind: typeof o.kind === "function" ? o.kind(x, y) : (o.kind ?? PAPER),
        poly: poly.flatMap(([a, b]) => [(a - x) / (0.075 * step), (b - y) / (0.05 * step)]),
        area,
      });
    }
  }
  return out;
}

const VALLEY = 0.5;
export const PEAK = 0.34;
/** Outline of the star: tip, valley, tip, valley... starting at the top. */
export const RIM: P2[] = Array.from({ length: 10 }, (_, i) => {
  const a = Math.PI / 2 + (i * Math.PI) / 5;
  const r = i % 2 ? VALLEY : 1;
  return [Math.cos(a) * r, Math.sin(a) * r];
});

/** A five-pointed star with folded faces, sorted from the bottom row to the top one. */
export function star(count: number, o: FaceOptions = {}): CardPose[] {
  let best: CardPose[] = [];
  // Slivers don't count as cards; stop at the size that gives the closest number of real ones.
  for (let step = 14 / Math.sqrt(count), near = 1e9; step > 0.3; step *= 0.97) {
    reseed(11);
    const cards = RIM.flatMap(([x, y], i) => {
      const [bx, by] = RIM[(i + 1) % 10];
      return face([[0, 0, PEAK], [x, y, 0], [bx, by, 0]], step, { kind: 5, shift: i * 0.37, ...o });
    });
    const off = Math.abs(cards.filter((c) => c.area > 0.25).length - count);
    if (off < near) {
      near = off;
      best = cards;
    } else if (off > near + count * 0.1) break;
  }
  return best.sort((a, b) => a.p[1] - b.p[1]);
}

const place = (cards: CardPose[], o: Vec3, k: number): CardPose[] => cards.map((c) => ({ ...c, p: [o[0] + c.p[0] * k, o[1] + c.p[1] * k, o[2] + c.p[2] * k], s: c.s * k }));

export function parcel(step: number): CardPose[] {
  const a = 0.68;
  const tape = (x: number) => (Math.abs(x) < 0.13 ? IRIS : PAPER);
  const side = (n: Vec3, up: Vec3, kind: FaceOptions["kind"]) => {
    const u = cross(up, n);
    const at = (x: number, y: number) => n.map((k, i) => (k + u[i] * x + up[i] * y) * a) as Vec3;
    return face([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], step, { up, kind, lift: 0.014, gap: 0.0015 });
  };
  return [
    ...side([0, 0, 1], [0, 1, 0], tape),
    ...side([0, 1, 0], [0, 0, -1], tape),
    ...side([1, 0, 0], [0, 1, 0], PAPER),
    ...side([-1, 0, 0], [0, 1, 0], PAPER),
    ...place(star(40, { kind: 5 }), [0.36, 0.34, a + 0.05], 0.24),
  ];
}

export function envelope(step: number): CardPose[] {
  const w = 1.02;
  const h = 0.68;
  const flap = 0.12;
  return [
    ...face([[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0]], step, { lift: 0.012, gap: 0.0015 }),
    // The flap: two folded halves that meet in a point under the seal.
    ...face([[0, -0.1, flap], [w, h, 0.05], [0, h, 0.05]], step, { kind: IRIS, lift: 0.012, gap: 0.0015 }),
    ...face([[0, -0.1, flap], [0, h, 0.05], [-w, h, 0.05]], step, { kind: IRIS, lift: 0.012, gap: 0.0015 }),
    ...place(star(40, { kind: 5 }), [0, -0.06, flap + 0.03], 0.27),
  ];
}
