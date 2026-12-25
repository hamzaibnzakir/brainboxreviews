/**
 * Shapes for the 3D stage. Every object (star, parcel, envelope) is built from the same
 * small review cards. Each builder returns card poses in object space, roughly inside [-1, 1].
 */
export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];
export interface CardPose {
  p: Vec3;
  q: Quat;
  /** Card scale. 1 is 0.15 x 0.10 units. */
  s: number;
  kind: number;
  /** Fake occlusion, 0 to 1. */
  ao: number;
}

export const PAPER = 0;
export const GOLD = 1;
export const IRIS = 2;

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

function norm(v: Vec3): Vec3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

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

interface PoseOptions {
  up?: Vec3;
  jitter?: number;
  roll?: number;
  shingle?: number;
  lift?: number;
  ao?: number;
}
function pose(p: Vec3, normal: Vec3, kind: number, s: number, o: PoseOptions = {}): CardPose {
  const j = o.jitter ?? 0.04;
  const lift = o.lift ?? rnd() * 0.02;
  const n = norm(normal);
  const q = qmul(qlook(n, o.up ?? [0, 1, 0]), qeuler(rr(-j, j) - (o.shingle ?? 0), rr(-j, j), rr(-j, j) * (o.roll ?? 1)));
  return { p: [p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift], q, s, kind, ao: o.ao ?? 0.84 + rnd() * 0.16 };
}

/** Signed distance to a five-pointed star. */
function sdStar(px: number, py: number, r: number, rf: number) {
  const kx = 0.809016994375;
  const ky = -0.587785252292;
  let x = Math.abs(px);
  let y = py;
  let d = Math.max(kx * x + ky * y, 0);
  x -= 2 * d * kx;
  y -= 2 * d * ky;
  d = Math.max(-kx * x + ky * y, 0);
  x += 2 * d * kx;
  y -= 2 * d * ky;
  x = Math.abs(x);
  y -= r;
  const bx = rf * -ky;
  const by = rf * kx - 1;
  const h = clamp((x * bx + y * by) / (bx * bx + by * by), 0, r);
  return Math.hypot(x - bx * h, y - by * h) * Math.sign(y * bx - x * by);
}

/** A puffy star, covered evenly on both sides. Sizes its cards to the number it gets. */
export function star(count: number, kind = GOLD, frontOnly = false): CardPose[] {
  const out: CardPose[] = [];
  const s = 1.14 * Math.sqrt(2200 / count) * (frontOnly ? 0.72 : 1);
  const round = 0.13;
  const inside = (x: number, y: number) => -(sdStar(x, y, 0.86, 0.46) - round);
  const height = (x: number, y: number) => {
    const i = inside(x, y);
    if (i <= 0) return 0;
    const u = 1 - Math.min(i / 0.42, 1);
    return 0.36 * Math.sqrt(1 - u * u);
  };
  for (let n = 1; out.length < count && n < count * 60; n++) {
    const x = ((0.5 + 0.7548776662 * n) % 1) * 2.1 - 1.05;
    const y = ((0.5 + 0.5698402909 * n) % 1) * 2.1 - 1.05;
    if (inside(x, y) < 0.012) continue;
    const e = 0.035;
    const h = height(x, y);
    const dx = (height(x + e, y) - height(x - e, y)) / (2 * e);
    const dy = (height(x, y + e) - height(x, y - e)) / (2 * e);
    if (((n * 0.6180339887) % 1) > Math.min(Math.sqrt(1 + dx * dx + dy * dy), 3.2) / 3.2) continue;
    const side = frontOnly || n % 5 < 3 ? 1 : -1;
    const lift = rnd();
    out.push(pose([x, y, side * h], [-dx, -dy, side], kind, s, { jitter: 0.06, roll: 4, shingle: 0.12, lift: lift * 0.04, ao: 0.76 + 0.24 * lift }));
  }
  return out;
}

/** Cards in brick rows on a flat rectangle. */
function sheet(o: Vec3, u: Vec3, v: Vec3, hu: number, hv: number, step: number, kind: number | ((x: number, y: number) => number), keep?: (x: number, y: number) => boolean): CardPose[] {
  const out: CardPose[] = [];
  const n = cross(u, v);
  const s = step * 1.12;
  const cols = Math.max(1, Math.round((2 * hu) / (0.15 * step)));
  const rows = Math.max(1, Math.round((2 * hv) / (0.1 * step)));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const a = clamp(((c + 0.5 + (r % 2 ? 0.22 : -0.22)) / cols) * 2 - 1, -1, 1);
      const b = ((r + 0.5) / rows) * 2 - 1;
      if (keep && !keep(a, b)) continue;
      // Keep whole cards inside the face so its edges stay straight.
      const x = clamp(a * hu, 0.074 * s - hu, hu - 0.074 * s);
      const y = clamp(b * hv, 0.049 * s - hv, hv - 0.049 * s);
      out.push(
        pose([o[0] + u[0] * x + v[0] * y, o[1] + u[1] * x + v[1] * y, o[2] + u[2] * x + v[2] * y], n, typeof kind === "function" ? kind(x, y) : kind, s, {
          up: v,
          jitter: 0.022,
          shingle: 0.06,
          lift: rnd() * 0.012,
        }),
      );
    }
  return out;
}

const place = (cards: CardPose[], o: Vec3, k: number): CardPose[] => cards.map((c) => ({ ...c, p: [o[0] + c.p[0] * k, o[1] + c.p[1] * k, o[2] + c.p[2] * k], s: c.s * k }));

/** Lay an object out at a finer or coarser spacing until it uses close to `count` cards. */
function fit(count: number, make: (step: number) => CardPose[]): CardPose[] {
  let step = 0.6;
  let cards = make(step);
  while (cards.length > count && step < 9) {
    step *= 1.04;
    cards = make(step);
  }
  const base = cards.length;
  for (let i = 0; cards.length < count; i++) {
    const c = cards[Math.floor(rnd() * base) % base];
    cards.push({ ...c, p: [c.p[0] * 0.985, c.p[1] * 0.985, c.p[2] * 0.985], s: c.s * 0.96, ao: 0.6 });
  }
  return cards;
}

export function parcel(count: number): CardPose[] {
  const a = 0.68;
  const tape = (x: number) => (Math.abs(x) < 0.11 ? IRIS : PAPER);
  const badge = place(star(Math.round(count * 0.1), GOLD, true), [0.36, 0.32, a + 0.03], 0.22);
  return fit(count, (k) => [
    ...sheet([0, 0, a], [1, 0, 0], [0, 1, 0], a, a, k, tape),
    ...sheet([0, 0, -a], [-1, 0, 0], [0, 1, 0], a, a, k * 1.6, PAPER),
    ...sheet([0, a, 0], [1, 0, 0], [0, 0, -1], a, a, k, tape),
    ...sheet([0, -a, 0], [1, 0, 0], [0, 0, 1], a, a, k * 1.6, PAPER),
    ...sheet([a, 0, 0], [0, 0, -1], [0, 1, 0], a, a, k, PAPER),
    ...sheet([-a, 0, 0], [0, 0, 1], [0, 1, 0], a, a, k, PAPER),
    ...badge,
  ]);
}

export function envelope(count: number): CardPose[] {
  const w = 1.02;
  const h = 0.68;
  const seal = place(star(Math.round(count * 0.14), GOLD, true), [0, -0.06, 0.18], 0.25);
  const flapEdge = (step: number) => {
    const out: CardPose[] = [];
    const s = step * 1.12;
    const n = Math.round(Math.hypot(w, h * 1.1) / (0.1 * step));
    for (const d of [-1, 1])
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < n; i++) {
          const f = (i + 0.5) / n;
          const up = norm([-d * h * 1.1, w, 0]);
          const x = d * w * f * 0.96 + up[0] * (0.05 + row * 0.07) * s;
          const y = -0.1 * h + 1.1 * h * f * 0.96 + up[1] * (0.05 + row * 0.07) * s;
          if (y < h - 0.04 * s && Math.abs(x) < w - 0.06 * s) out.push(pose([x, y, 0.115], [0, 0, 1], IRIS, s, { up, jitter: 0.02, shingle: 0.05, lift: rnd() * 0.014 }));
        }
    return out;
  };
  return fit(count, (k) => [
    ...sheet([0, 0, 0.03], [1, 0, 0], [0, 1, 0], w, h, k, PAPER),
    ...sheet([0, 0, -0.05], [-1, 0, 0], [0, 1, 0], w, h, k * 1.6, PAPER),
    ...sheet([0, 0, 0.09], [1, 0, 0], [0, 1, 0], w, h, k, IRIS, (x, y) => y > Math.abs(x) * 1.02 + 0.03),
    ...flapEdge(k),
    ...seal,
  ]);
}
