/**
 * The 3D stage: one small WebGL2 renderer with no dependencies.
 *
 * Layout lives in the page, not here. Inside the stage element:
 *  - [data-anchor="0|1|2"] boxes say where each 3D object sits and how big it is
 *  - [data-glass] elements become liquid glass panels
 *  - [data-quiet] elements are text that out-of-focus cards must stay clear of
 *  - data-floor on the stage itself puts the objects on a glossy floor
 * The engine sets --fill (height of the light), --px and --py (card under the pointer) and
 * data-busy (a new review is showing itself) on the stage.
 * so CSS media queries place everything on phones and desktops alike.
 *
 * Each frame: a small shadow map, the room, the cards (4x multisampled, no discard), the loose
 * cards blended on top, then one full-screen pass for bloom and glass.
 */
import { CARD_FS, CARD_VS, CORE_FS, CORE_VS, FULL_VS, GLASS_FS, MAX_PANELS, ROOM_FS, SHADOW_FS } from "./shaders";
import { CORNERS, PAPER, PEAK, RIM, WHOLE, clamp, cross, envelope, norm, parcel, qeuler, qmul, qrandom, qrot, rnd, rr, star, type CardPose, type Quat, type Vec3 } from "./shapes";
import { drawCard, drawPhoto, drawPrint, spot, type StageReview } from "./print";

export type { StageReview };
export type SceneName = "star" | "flow" | "vortex";
/** Published reviews, oldest first. The star shows them from its feet up. */
export interface StageHistory {
  count: number;
  goal: number;
  /** One digit per review, or per group of neighbouring reviews in a big store. */
  ratings: string;
  /** Reviews with a photo: their place in line and the picture. */
  photos: Array<{ rank: number; url: string }>;
}
/** A lit card stands for the review at `rank` (0 is the oldest); a waiting card has its `id`. */
export type StagePick = { rank: number; id?: undefined } | { id: string; rank?: undefined };
export interface StageOptions {
  scene: SceneName;
  reviews: StageReview[];
  /** How full the star is, 0 to 1. */
  level: number;
  history?: StageHistory;
  /** Reviews that wait for approval. They float around the star. */
  waiting?: StageReview[];
  /** Share of cards travelling between the objects of the "flow" scene, 0 to 1. */
  flow?: number;
  /** Vortex only: true pulls the cards out of the funnel and into the star. */
  gather?: boolean;
  onPick?: (pick: StagePick | null) => void;
  /** The lit card under the pointer. */
  onPoint?: (rank: number | null) => void;
  onReady?: () => void;
  onFail?: () => void;
}
export interface StageHandle {
  setLevel(level: number): void;
  setHistory(history: StageHistory | undefined): void;
  setWaiting(reviews: StageReview[]): void;
  setFlow(flow: number): void;
  setReviews(reviews: StageReview[]): void;
  setGather(on: boolean): void;
  setSpin(on: boolean): void;
  /** Keeps only reviews with this rating lit. 0 lights them all. */
  setOnly(rating: number): void;
  /** Prints a review on the opened card. */
  show(review: StageReview): void;
  /** Sends a new review into the star, from a point on screen or as a card that shows itself first. */
  addReview(from?: { x: number; y: number }, review?: StageReview): void;
  burst(): void;
  /** Draws a frame right now, for a browser that never got round to the first one. */
  wake(): void;
  /** Puts the opened card back, or into the next free place in the star. */
  closeCard(joins?: boolean): void;
  destroy(): void;
}

const UNIT = 100; // CSS pixels per world unit at the focal plane
const CAM = 9;
const LIGHT: Vec3 = [-0.4851, 0.6063, 0.6305];
const ROWS = 10; // texels per card: two poses, what it is, and its outline
const ORBS = 9; // one card moved by hand, and up to eight waiting reviews
type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

/** Starts a program. Asking for the result waits for it, so start them all first: drivers build them side by side. */
function compile(gl: WebGL2RenderingContext, vs: string, fs: string): () => Program {
  const p = gl.createProgram()!;
  const shaders = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const).map(([type, src]) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
    return s;
  });
  gl.linkProgram(p);
  return () => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || shaders.map((s) => gl.getShaderInfoLog(s)).join(" ") || "link");
    const u: Program["u"] = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i)!.name;
      u[name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  };
}

/** How many cards to build the star from, so that each stands for a whole number of reviews (or the reverse). */
function cellsFor(goal: number, ideal: number) {
  return goal > ideal * 1.35 ? goal / Math.round(goal / ideal) : goal * Math.max(1, Math.round(ideal / goal));
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
type Pose = { p: Vec3; q: Quat; s: number };
function blend(a: Pose, b: Pose, t: number, arc = 0): Pose {
  const k = a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3] < 0 ? -1 : 1;
  const q = a.q.map((v, i) => mix(v, b.q[i] * k, t)) as Quat;
  const l = Math.hypot(...q) || 1;
  const up = Math.sin(t * Math.PI) * arc;
  return { p: [mix(a.p[0], b.p[0], t), mix(a.p[1], b.p[1], t) + up * 0.4, mix(a.p[2], b.p[2], t) + up], q: q.map((v) => v / l) as Quat, s: mix(a.s, b.s, t) };
}

export function createStage(root: HTMLElement, canvas: HTMLCanvasElement, options: StageOptions): StageHandle {
  const opts = { flow: 0.6, ...options };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = root.clientWidth < 640;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "default" });
  if (!gl) throw new Error("WebGL2 is not available");

  /* ---------- cards ---------- */
  const anchor = root.querySelector<HTMLElement>("[data-anchor]");
  const radius = Math.min(anchor?.clientWidth ?? 300, anchor?.clientHeight ?? 300) / 2;
  const ideal = clamp((1.47 * radius * radius) / 560, 42, 125);
  const wide = root.clientWidth / UNIT / 2;
  const tall = root.clientHeight / UNIT / 2;
  type Item = { a: number[]; aq: Quat; b: number[]; bq: Quat; kind: number; group: number; at: number; print: number; poly: number[] };
  const items: Item[] = [];
  const cells: CardPose[] = star(cellsFor(opts.history?.goal ?? ideal, ideal));
  const home = opts.scene === "flow" ? 2 : 0; // which object is the star
  const from = () => (opts.scene === "vortex" ? [rnd(), rnd(), 0, rr(1.3, 2.3)] : [rr(-wide, wide) * 1.3, rr(-tall, tall) * 1.4, rr(-5, 3), rr(0.8, 1.3)]);
  const body = (c: CardPose, group: number, at: number, sink = 0) =>
    items.push({ a: from(), aq: qrandom(), b: [c.p[0], c.p[1], c.p[2] - sink, c.s], bq: c.q, kind: c.kind, group, at, print: Math.floor(rnd() * 8), poly: c.poly });
  cells.forEach((c, i) => body(c, home, i));
  if (opts.scene === "flow") {
    const step = small ? 1.9 : 1.5;
    [parcel(step), envelope(step)].forEach((cards, g) => cards.forEach((c) => body(c, g, -99)));
  }
  // The funnel needs more cards than the star has room for. The rest slip in under the others.
  if (opts.scene === "vortex") for (let i = small ? 260 : 520; i > 0; i--) {
    const at = Math.floor(rnd() * cells.length);
    body(cells[at], 0, at, 0.02);
  }
  const BODY = items.length;
  const loose = (group: number, a: number[], b: number[], kind = PAPER, bq = qrandom(), at = 0) =>
    items.push({ a, aq: qrandom(), b, bq, kind, group, at, print: items.length % 8, poly: WHOLE });
  // Far to near, because out-of-focus cards are blended.
  const drift = Array.from({ length: small ? 6 : 15 }, (_, i): number[] => (i > (small ? 4 : 11) ? [rr(-wide, wide) * 0.5, (i % 2 ? 1 : -1) * tall * 0.52, rr(3.2, 4.4), rr(1.7, 2.3)] : [rr(-wide, wide) * 1.25, rr(-tall, tall) * 1.2, rr(-5.5, -1.8), rr(1.9, 2.9)])).sort((a, b) => a[2] - b[2]);
  drift.forEach((p) => loose(30, p, p, rnd() < 0.25 ? 5 : PAPER, qeuler(rr(-0.7, 0.7), rr(-0.9, 0.9), rr(-0.5, 0.5))));
  if (opts.scene === "flow") {
    const n = small ? 60 : 110;
    for (let i = 0; i < n; i++) loose(10 + (i % 2), [0, 0, 0, rr(1.6, 2.4)], [rnd(), rnd(), rnd(), (i + 0.5) / n]);
  }
  for (let i = 0; i < 16; i++) loose(20, [0, 0, 0, 0], [0, 0, 0, rr(1.4, 2.4)]);
  for (let i = ORBS - 1; i >= 0; i--) loose(40, [0, 0, 0, 0], [0, 0, 0, 0], PAPER, [0, 0, 0, 1], i);
  const N = items.length;
  const data = new Float32Array(N * ROWS * 4);
  items.forEach((c, i) => {
    [c.a, c.aq, c.b, c.bq, [c.kind, c.group, c.at, c.print]].forEach((v, r) => data.set(v, (r * N + i) * 4));
    for (let k = 0; k < CORNERS * 2; k++) data[((5 + (k >> 2)) * N + i) * 4 + (k & 3)] = c.poly[k];
  });
  const meta = (i: number, k: 0 | 3, v: number) => (data[(4 * N + i) * 4 + k] = v);

  /* ---------- GL ---------- */
  const V = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DShadow;\n";
  const [solid, soft, solidShade, softShade, room, core, glass] = [
    ...["", "#define LOOSE\n", "#define SHADOW\n", "#define SHADOW\n#define LOOSE\n"].map((d, i) => compile(gl, V + d + CARD_VS, V + d + (i > 1 ? SHADOW_FS : CARD_FS))),
    compile(gl, FULL_VS, ROOM_FS),
    compile(gl, CORE_VS, CORE_FS),
    compile(gl, FULL_VS, GLASS_FS),
  ].map((done) => done());
  const mesh = (width: number, verts: number[], index: number[]) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, width, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    return { vao, n: index.length };
  };
  const empty = gl.createVertexArray();
  const ring = [...Array(CORNERS).keys()];
  const fan = mesh(3, [0, ...ring.map((i) => i + 1)].flatMap((i) => [i, 0, 0]), ring.flatMap((i) => [0, i + 1, ((i + 1) % CORNERS) + 1]));
  const cols = [...Array(7).keys()];
  const sheet = mesh(3, [-1, 1].flatMap((y) => cols.flatMap((x) => [x / 3 - 1, y, 0])), cols.slice(1).flatMap((x) => [x - 1, x, x + 6, x, x + 7, x + 6]));
  // The shell inside the star: a thin raised rim for a clean outline, then a floor just under the cards.
  const loop = (k: number, z: number, w: number) => RIM.flatMap(([x, y]) => [x * k, y * k, z, w]);
  const shell = mesh(4, [0, 0, PEAK - 0.045, 0, 0, 0, -PEAK, 0, ...loop(0.95, PEAK * 0.05 - 0.04, 0.95), ...loop(1.014, 0.004, 1)], RIM.flatMap((_, i) => {
    const j = (i + 1) % 10;
    return [0, i + 2, j + 2, i + 2, i + 12, j + 12, i + 2, j + 12, j + 2, 1, j + 12, i + 12];
  }));

  const bind = (unit: number, tex: WebGLTexture | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  };
  const filter = (min: number, mag: number) => {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  const dataTex = gl.createTexture();
  bind(0, dataTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, ROWS, 0, gl.RGBA, gl.FLOAT, data);
  filter(gl.NEAREST, gl.NEAREST);
  const pushMeta = () => {
    bind(0, dataTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 4, N, 1, gl.RGBA, gl.FLOAT, data, 4 * N * 4);
  };

  const TW = 256;
  const TH = 170;
  const atlas = gl.createTexture();
  bind(1, atlas);
  gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGBA8, TW * 4, TH * 5);
  filter(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  const an = gl.getExtension("EXT_texture_filter_anisotropic");
  if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  const paste = (n: number, art: HTMLCanvasElement) => {
    const [x, y] = spot(n);
    bind(1, atlas);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x * TW, y * TH, gl.RGBA, gl.UNSIGNED_BYTE, art);
    gl.generateMipmap(gl.TEXTURE_2D);
  };
  let dead = false;
  let printed: StageReview[] = [];
  const print = (list: StageReview[]) => {
    printed = list;
    for (let i = 0; i < 8; i++) paste(i, drawPrint(list.length ? list[i % list.length] : null, TW, TH));
  };
  /** Pictures come from the store's own review photos. One that can't be read is skipped. */
  const photo = (url: string, done: (img: HTMLImageElement) => void) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (dead) return;
      try {
        done(img);
        kick();
      } catch {
        // A picture without permission to be read stays a printed card.
      }
    };
    img.src = url;
  };

  /* ---------- reviews in the star ---------- */
  let history = opts.history;
  const rankOf = (cell: number) => Math.floor(((cell + 0.5) / cells.length) * (history?.goal ?? 1));
  const cellOf = (rank: number) => clamp(Math.floor(((rank + 0.5) / (history?.goal ?? 1)) * cells.length), 0, cells.length - 1);
  const hung = new Map<string, number>(); // photo address -> atlas tile
  function lay() {
    const h = history;
    items.forEach((c, i) => {
      if (i >= BODY || c.group !== home) return;
      const rank = rankOf(c.at);
      meta(i, 0, h && h.count && rank < h.count ? Number(h.ratings[Math.floor((rank / h.count) * h.ratings.length)]) || 5 : 5);
      meta(i, 3, c.print);
    });
    h?.photos.forEach((p) => {
      const n = hung.get(p.url);
      if (n !== undefined) return void meta(cellOf(p.rank), 3, n);
      if (hung.size > 7) return;
      hung.set(p.url, -1);
      photo(p.url, (img) => {
        const tile = 8 + [...hung.values()].filter((v) => v > 0).length;
        paste(tile, drawPhoto(img, TW, TH));
        hung.set(p.url, tile);
        lay();
      });
    });
    h?.photos.forEach((p) => hung.get(p.url) === -1 && meta(cellOf(p.rank), 3, items[cellOf(p.rank)].print));
    pushMeta();
  }
  let waiting: StageReview[] = [];
  const wait = (list: StageReview[]) => {
    waiting = list.slice(0, small ? 3 : ORBS - 1);
    waiting.forEach((r, i) => {
      const n = printed.findIndex((p) => p.id === r.id);
      meta(N - 2 - i, 0, r.rating);
      meta(N - 2 - i, 3, Math.max(0, n));
    });
    pushMeta();
  };

  // Scene target: multisampled, then resolved to a texture with mipmaps for frost, bloom and the floor.
  const msaa = gl.createFramebuffer();
  const colorRb = gl.createRenderbuffer();
  const depthRb = gl.createRenderbuffer();
  const resolved = gl.createFramebuffer();
  const sceneTex = gl.createTexture();
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
  const SHADE = small ? 640 : 1024;
  const shadeTex = gl.createTexture();
  const shade = gl.createFramebuffer();
  bind(3, shadeTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, SHADE, SHADE);
  filter(gl.LINEAR, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shade);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadeTex, 0);

  let W = 0;
  let H = 0;
  let cssW = 1;
  let cssH = 1;
  let dpr = Math.min(devicePixelRatio || 1, small ? 1.75 : 1.6);
  let fresh = true; // the floor mirrors the last frame, so the very first one is drawn twice
  const VP = new Float32Array(16);
  const LVP = new Float32Array(16);
  function resize() {
    const r = canvas.getBoundingClientRect();
    cssW = Math.max(1, r.width);
    cssH = Math.max(1, r.height);
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (w === W && h === H) return;
    const g = gl!;
    fresh = true;
    W = canvas.width = w;
    H = canvas.height = h;
    g.bindRenderbuffer(g.RENDERBUFFER, colorRb);
    g.renderbufferStorageMultisample(g.RENDERBUFFER, samples, g.RGBA8, W, H);
    g.bindRenderbuffer(g.RENDERBUFFER, depthRb);
    g.renderbufferStorageMultisample(g.RENDERBUFFER, samples, g.DEPTH_COMPONENT24, W, H);
    g.bindFramebuffer(g.FRAMEBUFFER, msaa);
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, colorRb);
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, depthRb);
    bind(2, sceneTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    filter(g.LINEAR_MIPMAP_LINEAR, g.LINEAR);
    g.generateMipmap(g.TEXTURE_2D);
    g.bindFramebuffer(g.FRAMEBUFFER, resolved);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, sceneTex, 0);
  }

  /* ---------- state ---------- */
  const gathers = opts.scene !== "vortex";
  let gather = gathers || Boolean(opts.gather);
  const S = {
    time: 0,
    t: reduce && gather ? 1 : 0,
    level: reduce ? opts.level : 0,
    levelTo: opts.level,
    wave: 1,
    burst: 0,
    burstV: 0,
    spin: 0,
    spinTo: 0,
    ptr: [9, 9],
    ptrTo: [9, 9],
    on: 0,
    onTo: 0,
    tilt: [0, 0],
    eye: [0, 0],
    drop: [0, 0, 0],
    k: reduce ? 8 : 90,
    comet: 1,
    from: [0, 0, 0, 0.5],
    only: 0,
    point: -1,
    // The card moved by hand: opened by a click, or a new review coming in.
    hand: "" as "" | "open" | "land",
    handT: 0,
    openTo: 0,
    source: -1, // a card in the star, or -2 - n for waiting card n
  };
  const hover = new Float32Array(MAX_PANELS);
  const world = (x: number, y: number): [number, number] => [(x - cssW / 2) / UNIT, (cssH / 2 - y) / UNIT];
  const toScreen = (p: Vec3): [number, number] => {
    const k = 1 / (CAM - p[2]);
    return [cssW / 2 + (p[0] * CAM - p[2] * S.eye[0]) * k * UNIT, cssH / 2 - (p[1] * CAM - p[2] * S.eye[1]) * k * UNIT];
  };
  /** A pose near the camera that covers a box on the page. */
  const facing = (r: DOMRect | undefined, base: DOMRect, z: number): Pose => {
    const [x, y] = r?.width ? world(r.left - base.left + r.width / 2, r.top - base.top + r.height / 2) : [0, 0];
    const k = (CAM - z) / CAM;
    return { p: [x * k + (z * S.eye[0]) / CAM, y * k + (z * S.eye[1]) / CAM, z], q: qeuler(0.02, Math.sin(S.time * 0.9) * 0.05, 0), s: ((r?.width || 200) / UNIT / 0.15) * k };
  };
  const objects: Array<{ x: number; y: number; s: number; q: Quat }> = [];
  const slot = (i: number): Pose => {
    const o = objects[home];
    const c = cells[i];
    const p = qrot(o.q, c.p);
    return { p: [o.x + p[0] * o.s, o.y + p[1] * o.s, p[2] * o.s], q: qmul(o.q, c.q), s: c.s * o.s };
  };
  const orbit = (k: number): Pose => {
    const o = objects[home];
    const a = S.time * 0.1 + k * 2.39996 + 0.5;
    return {
      p: [o.x + Math.cos(a) * o.s * (small ? 1 : 1.3), o.y + o.s * (0.62 - ((k * 0.382) % 1) * 1.1) + Math.sin(S.time * 0.6 + k * 2) * 0.05, Math.sin(a) * o.s * 0.75 + 0.75],
      q: qeuler(Math.sin(S.time * 0.5 + k) * 0.16 - 0.1, -Math.cos(a) * 0.45, Math.sin(k * 5 + S.time * 0.3) * 0.16),
      s: small ? 2.7 : 3.5,
    };
  };

  function measure() {
    const base = root.getBoundingClientRect();
    const angle: Vec3[] = opts.scene === "flow" ? [[0.42, -0.56, 0.02], [0.1, -0.32, 0.05], [0.04, -0.3, 0.05]] : [[0.03, -0.27, 0.07]];
    objects.length = 0;
    root.querySelectorAll<HTMLElement>("[data-anchor]").forEach((a, i) => {
      const r = a.getBoundingClientRect();
      const [x, y] = world(r.left - base.left + r.width / 2, r.top - base.top + r.height / 2);
      const sway = Math.sin(S.time * 0.35 + i * 1.3) * 0.12;
      const e = angle[Math.min(i, angle.length - 1)];
      objects.push({
        x,
        y: y + Math.sin(S.time * 0.55 + i * 1.7) * 0.025,
        s: Math.min(r.width, r.height) / 2 / UNIT,
        q: qeuler(e[0] + S.tilt[1] * 0.2, e[1] + S.tilt[0] * 0.34 + sway, e[2] + Math.sin(S.time * 0.27 + i) * 0.025),
      });
    });
    while (objects.length < 3) objects.push(objects[0] ?? { x: 0, y: 0, s: 1, q: [0, 0, 0, 1] });
    return base;
  }

  /** Projections for the camera, which moves a little while the page plane stays put, and for the lamp. */
  function aim() {
    const hw = cssW / UNIT / 2;
    const hh = cssH / UNIT / 2;
    VP.set([CAM / hw, 0, 0, 0, 0, CAM / hh, 0, 0, -S.eye[0] / hw, -S.eye[1] / hh, -28 / 24, -1, 0, 0, (2 * 26 * 2) / -24 + (CAM * 28) / 24, CAM]);
    const right = norm(cross([0, 1, 0], LIGHT));
    const up = cross(LIGHT, right);
    const at = (v: Vec3, o: { x: number; y: number }) => v[0] * o.x + v[1] * o.y;
    const use = opts.scene === "flow" ? objects : [objects[0]];
    const span = (v: Vec3) => {
      const lo = Math.min(...use.map((o) => at(v, o) - o.s * 1.25));
      const hi = Math.max(...use.map((o) => at(v, o) + o.s * 1.25));
      return [(lo + hi) / 2, (hi - lo) / 2];
    };
    const [cx, rx] = span(right);
    const [cy, ry] = span(up);
    const d = use.reduce((t, o) => t + at(LIGHT, o), 0) / use.length;
    for (let i = 0; i < 3; i++) LVP.set([right[i] / rx, up[i] / ry, -LIGHT[i] / 7, 0], i * 4);
    LVP.set([-cx / rx, -cy / ry, d / 7, 1], 12);
  }

  const fillAt = (level: number) => level * cells.length - 0.5;
  /** Height of the light inside the star for a given level, in star space. */
  const fillY = (level: number) => {
    const f = clamp(fillAt(level), -1, cells.length);
    if (f < 0) return -1.1;
    if (f >= cells.length - 1) return 1.2;
    const i = Math.floor(f);
    return mix(cells[i].p[1], cells[i + 1].p[1], f - i) + 0.05 * cells[0].s;
  };
  const markLevel = () => root.style.setProperty("--fill", `${((1 - clamp(fillY(S.levelTo), -0.81, 1)) * 50).toFixed(1)}%`);

  function draw() {
    const g = gl!;
    const base = measure();
    aim();
    const o = objects[home];
    const poses = Array.from({ length: ORBS }, (_, k): Pose => (k && k <= waiting.length ? orbit(k - 1) : { p: [0, 0, 0], q: [0, 0, 0, 1], s: 0 }));
    let hidden = -1;
    if (S.hand) {
      const src = S.source < -1 ? poses[-1 - S.source] : slot(Math.max(0, S.source));
      if (S.hand === "open") poses[0] = blend(src, facing(root.querySelector("[data-focus]")?.getBoundingClientRect(), base, 2.4), smooth(S.handT), 0.9);
      else {
        const near: Pose = { p: [o.x - o.s * 1.15, o.y + o.s * 0.12, 2.6], q: qeuler(0.03, 0.16, 0.04), s: small ? 8 : 12 };
        const t = S.handT;
        poses[0] = t < 0.55 ? blend({ p: [-wide * 1.2, tall * 0.5, 4], q: qeuler(0.6, -1.4, 0.7), s: 6 }, near, smooth(clamp(t / 0.36, 0, 1)), 0.3) : blend(near, src, smooth((t - 0.55) / 0.45), 0.5);
      }
      if (S.source < -1) poses[-1 - S.source] = { ...src, s: 0 };
      else if (S.hand === "open") hidden = S.source;
    }

    const cardUniforms = ({ p, u }: Program) => {
      g.useProgram(p);
      g.uniform1i(u.uData, 0);
      g.uniform1i(u.uAtlas, 1);
      g.uniform1i(u.uShadow, 3);
      g.uniformMatrix4fv(u.uVP, false, VP);
      g.uniformMatrix4fv(u.uLightVP, false, LVP);
      g.uniform3f(u.uCam, S.eye[0], S.eye[1], CAM);
      g.uniform1i(u.uScene, opts.scene === "vortex" ? 2 : 0);
      g.uniform1f(u.uT, S.t);
      g.uniform1f(u.uTime, S.time);
      g.uniform1f(u.uFill, fillAt(S.level));
      g.uniform1f(u.uFillY, fillY(S.level));
      g.uniform1f(u.uWave, S.wave);
      g.uniform1f(u.uBurst, S.burst);
      g.uniform1f(u.uAspect, cssW / cssH);
      g.uniform1f(u.uPtrOn, S.on);
      g.uniform2f(u.uPtr, S.ptr[0], S.ptr[1]);
      g.uniform1f(u.uSpin, S.spin);
      g.uniform1f(u.uOnly, S.only);
      g.uniform1f(u.uFlow, opts.flow);
      g.uniform1f(u.uComet, S.comet);
      g.uniform4f(u.uFrom, S.from[0], S.from[1], S.from[2], S.from[3]);
      g.uniform3i(u.uMark, S.point, hidden, history?.count && S.level > S.levelTo - 0.01 ? Math.floor(fillAt(S.levelTo)) : -1);
      g.uniform4fv(u.uObj, objects.slice(0, 3).flatMap((b) => [b.x, b.y, 0, b.s]));
      g.uniform4fv(u.uRot, objects.slice(0, 3).flatMap((b) => b.q));
      g.uniform4fv(u.uQuiet, quiet);
      g.uniform4fv(u.uOrb, poses.flatMap((b) => [...b.p, b.s]));
      g.uniform4fv(u.uOrbQ, poses.flatMap((b) => b.q));
      g.uniform2f(u.uHero, 16, S.hand === "open" ? smooth(S.handT) : S.handT < 0.75 ? 0.8 : 0.8 - (S.handT - 0.75) * 3);
      g.uniform2f(u.uTilt, S.tilt[0], S.tilt[1]);
    };
    const quiet: number[] = [];
    root.querySelectorAll<HTMLElement>("[data-quiet]").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (quiet.length < 8) quiet.push(((r.left - base.left + r.width / 2) / cssW) * 2 - 1, 1 - ((r.top - base.top + r.height / 2) / cssH) * 2, (r.width + 24) / cssW, (r.height + 20) / cssH);
    });
    while (quiet.length < 8) quiet.push(9, 9, 0, 0);
    const cardsFrom = (prog: Program, m: { vao: WebGLVertexArrayObject | null; n: number }, first: number, count: number) => {
      cardUniforms(prog);
      g.uniform1i(prog.u.uBase, first);
      g.bindVertexArray(m.vao);
      g.drawElementsInstanced(g.TRIANGLES, m.n, g.UNSIGNED_SHORT, 0, count);
    };

    // 1. Shadows, seen from the lamp. Out-of-focus cards don't cast any.
    g.bindFramebuffer(g.FRAMEBUFFER, shade);
    g.viewport(0, 0, SHADE, SHADE);
    g.enable(g.DEPTH_TEST);
    g.depthMask(true);
    g.clear(g.DEPTH_BUFFER_BIT);
    const lampOn = smooth(clamp(S.t * 3 - 2, 0, 1));
    const inside = (vp: Float32Array) => {
      if (!lampOn) return;
      g.useProgram(core.p);
      g.bindVertexArray(shell.vao);
      g.uniformMatrix4fv(core.u.uVP, false, vp);
      g.uniform4f(core.u.uObj, o.x, o.y, 0, o.s * (0.9 + 0.1 * lampOn));
      g.uniform4fv(core.u.uRot, o.q);
      g.uniform1f(core.u.uFillY, fillY(S.level));
      g.uniform1f(core.u.uT, lampOn);
      g.uniform1f(core.u.uOnly, S.only);
      g.drawElements(g.TRIANGLES, shell.n, g.UNSIGNED_SHORT, 0);
    };
    inside(LVP);
    cardsFrom(solidShade, fan, 0, BODY);
    cardsFrom(softShade, sheet, BODY + drift.length, N - BODY - drift.length);

    // 2. The room, with last frame's picture mirrored in the floor.
    g.bindFramebuffer(g.FRAMEBUFFER, msaa);
    g.viewport(0, 0, W, H);
    g.clear(g.DEPTH_BUFFER_BIT);
    g.depthMask(false);
    g.useProgram(room.p);
    g.bindVertexArray(empty);
    const row = Math.max(...objects.map((b) => b.y)) - Math.min(...objects.map((b) => b.y)) < o.s;
    const unit = UNIT * dpr;
    g.uniform1i(room.u.uTex, 2);
    g.uniform2f(room.u.uRes, W, H);
    g.uniform1f(room.u.uUnit, unit);
    g.uniform1f(room.u.uFloor, root.dataset.floor !== undefined && row ? H / 2 + (Math.min(...objects.map((b) => b.y - b.s * (home ? 0.9 : 0.86))) - 0.03) * unit : -9e4);
    g.uniform3f(room.u.uGlow, W / 2 + o.x * unit, H / 2 + o.y * unit, o.s * unit);
    g.uniform1f(room.u.uFillY, fillY(S.level));
    g.uniform1f(room.u.uLit, Math.min(1, S.level * 4) * smooth(clamp(S.t * 2 - 1, 0, 1)) * (S.only ? 0.55 : 1));
    g.drawArrays(g.TRIANGLES, 0, 3);

    // 3. The lamp inside the star, its cards, then everything that floats.
    g.depthMask(true);
    inside(VP);
    cardsFrom(solid, fan, 0, BODY);
    g.depthMask(false);
    g.enable(g.BLEND);
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    cardsFrom(soft, sheet, BODY, N - BODY);
    g.disable(g.BLEND);

    g.bindFramebuffer(g.READ_FRAMEBUFFER, msaa);
    g.bindFramebuffer(g.DRAW_FRAMEBUFFER, resolved);
    g.blitFramebuffer(0, 0, W, H, 0, 0, W, H, g.COLOR_BUFFER_BIT, g.NEAREST);
    g.invalidateFramebuffer(g.READ_FRAMEBUFFER, [g.COLOR_ATTACHMENT0, g.DEPTH_ATTACHMENT]);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    bind(2, sceneTex);
    g.generateMipmap(g.TEXTURE_2D);

    // 4. Bloom and glass.
    g.disable(g.DEPTH_TEST);
    g.useProgram(glass.p);
    g.bindVertexArray(empty);
    const rects: number[] = [];
    const shapes: number[] = [];
    let n = 0;
    root.querySelectorAll<HTMLElement>("[data-glass]").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (n >= MAX_PANELS || r.width < 2) return;
      const over = S.on > 0.3 && el.matches("a:hover, button:hover, label:hover") ? 1 : 0;
      hover[n] += (over - hover[n]) * (reduce ? 1 : 0.16);
      rects.push((r.left - base.left + r.width / 2) * dpr, H - (r.top - base.top + r.height / 2) * dpr, (r.width / 2) * dpr, (r.height / 2) * dpr);
      shapes.push(Math.min(Number(el.dataset.glass) || 18, r.height / 2) * dpr, hover[n]);
      n++;
    });
    while (rects.length < MAX_PANELS * 4) rects.push(0);
    while (shapes.length < MAX_PANELS * 2) shapes.push(0);
    const v = glass.u;
    g.uniform1i(v.uTex, 2);
    g.uniform2f(v.uRes, W, H);
    g.uniform1f(v.uDpr, dpr);
    g.uniform1f(v.uK, S.k);
    g.uniform1f(v.uTime, S.time);
    g.uniform1i(v.uPanels, n);
    g.uniform4fv(v.uRect, rects);
    g.uniform2fv(v.uShape, shapes);
    g.uniform3f(v.uDrop, S.drop[0] * dpr, H - S.drop[1] * dpr, reduce ? 0 : S.drop[2] * dpr);
    g.uniform2f(v.uLight, S.tilt[0], S.tilt[1]);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }

  /* ---------- loop ---------- */
  let raf = 0;
  let last = 0;
  let onScreen = true;
  let frames = 0;
  let slow = 0.016;
  let ready = false;
  let splash = 0;
  /** Takes the opened card back to where it came from, for good. */
  const drop = () => {
    S.hand = "";
    S.source = -1;
    root.removeAttribute("data-busy");
  };
  function frame(now: number) {
    raf = 0;
    if (dead) return;
    try {
      step(now);
    } catch (error) {
      console.error("[brainbox] 3D stopped", error);
      dead = true;
      opts.onFail?.();
    }
  }
  function step(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const ease = (rate: number) => (reduce ? 1 : 1 - Math.exp(-dt * rate));
    if (!reduce) {
      S.time += dt;
      // Lower the resolution on slow devices instead of dropping frames.
      slow = slow * 0.94 + dt * 0.06;
      if (++frames % 50 === 0 && slow > 0.027 && dpr > 0.85) {
        dpr = Math.max(0.8, dpr * 0.8);
        resize();
      }
    }
    if (gathers) S.t = Math.min(1, S.t + dt / 1.9 + (reduce ? 1 : 0));
    else S.t = clamp(S.t + ((gather ? 1 : -1) * dt) / 1.7 + (reduce ? (gather ? 1 : -1) : 0), 0, 1);
    // A review that is still flying in hasn't lit its card yet.
    if (S.hand !== "land" && S.t > 0.7) S.level += (S.levelTo - S.level) * ease(1.7);
    S.wave += (1 - S.wave) * ease(0.9);
    S.spin += (S.spinTo - S.spin) * ease(2.5);
    S.k += (9 - S.k) * ease(2.2);
    S.burstV += (-S.burst * 60 - S.burstV * 9) * dt;
    S.burst = Math.max(-0.1, S.burst + S.burstV * dt);
    if (S.comet < 1) {
      S.comet = Math.min(1, S.comet + dt / 1.25);
      if (splash && S.comet > 0.8) {
        splash = 0;
        S.wave = 4;
        S.burstV = 1.2;
      }
    }
    const dx = (S.ptrTo[0] * 0.5 + 0.5) * cssW - S.drop[0];
    const dy = (0.5 - S.ptrTo[1] * 0.5) * cssH - S.drop[1];
    if (S.onTo) {
      if (S.drop[2] < 0.5) {
        S.drop[0] += dx;
        S.drop[1] += dy;
      } else {
        S.drop[0] += dx * ease(9);
        S.drop[1] += dy * ease(9);
      }
    }
    S.drop[2] += ((S.onTo ? 17 + Math.min(9, Math.hypot(dx, dy) * 0.12) : 0) - S.drop[2]) * ease(7);
    for (const k of [0, 1] as const) {
      S.ptr[k] += (S.ptrTo[k] - S.ptr[k]) * ease(12);
      S.tilt[k] += ((S.onTo ? S.ptrTo[k] * (k ? -1 : 1) : 0) - S.tilt[k]) * ease(3);
    }
    S.on += (S.onTo - S.on) * ease(6);
    S.eye = reduce ? [0, 0] : [S.tilt[0] * 0.75 + Math.sin(S.time * 0.23) * 0.2, -S.tilt[1] * 0.4 + Math.sin(S.time * 0.19 + 1) * 0.1];
    if (S.hand === "open") {
      S.handT = reduce ? S.openTo : clamp(S.handT + ((S.openTo ? 1 : -1) * dt) / 0.75, 0, 1);
      if (!S.openTo && !S.handT) drop();
    } else if (S.hand === "land") {
      S.handT += dt / 2.6;
      if (S.handT >= 1) {
        if (S.source > -1) S.wave = 4;
        drop();
      }
    }
    if (fresh) draw();
    fresh = false;
    draw();
    if (opts.onPoint) point();
    if (!ready) {
      ready = true;
      opts.onReady?.();
    }
    if (!reduce) kick();
  }
  function kick() {
    if (!raf && !dead && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
  }

  /* ---------- input ---------- */
  const local = (e: PointerEvent | MouseEvent) => {
    const r = root.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const move = (e: PointerEvent) => {
    if (reduce) return;
    const [x, y] = local(e);
    S.ptrTo = [(x / cssW) * 2 - 1, 1 - (y / cssH) * 2];
    if (S.ptr[0] > 5) S.ptr = [...S.ptrTo];
    S.onTo = 1;
  };
  const leave = () => {
    S.onTo = 0;
  };
  const up = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") leave();
  };
  /** The card under a point: one in the star, or -2 - n for waiting card n. */
  function pick(x: number, y: number, reach = 24) {
    let best = -1;
    let least = reach;
    const near = (p: Vec3, i: number, k: number) => {
      const [px, py] = toScreen(p);
      const d = Math.hypot(px - x, py - y) * k;
      if (d < least) {
        least = d;
        best = i;
      }
    };
    waiting.forEach((_, k) => near(orbit(k).p, -2 - k, 0.7));
    if (best < -1) return best;
    const o = objects[home];
    cells.forEach((c, i) => {
      if (qrot(o.q, qrot(c.q, [0, 0, 1]))[2] > 0.2) near(slot(i).p, i, 1);
    });
    return best;
  }
  let told: number | null = null;
  function point() {
    const i = S.onTo && !S.hand ? pick((S.ptrTo[0] * 0.5 + 0.5) * cssW, (0.5 - S.ptrTo[1] * 0.5) * cssH) : -1;
    const lit = i > -1 && rankOf(i) < (history?.count ?? 0);
    S.point = lit ? i : -1;
    const now = lit ? rankOf(i) : null;
    root.style.cursor = opts.onPick && (lit || i < -1) ? "pointer" : "";
    if (now !== null) {
      const [x, y] = toScreen(slot(i).p);
      root.style.setProperty("--px", `${x.toFixed(0)}px`);
      root.style.setProperty("--py", `${y.toFixed(0)}px`);
    }
    if (now !== told) opts.onPoint?.((told = now));
  }
  const click = (e: MouseEvent) => {
    if ((e.target as Element).closest("a, button, input, label, textarea, s-button, [data-glass]")) return;
    if (S.hand === "open") return api.closeCard();
    if (!opts.onPick) return api.burst();
    const [x, y] = local(e);
    const i = pick(x, y);
    const review = i < -1 ? waiting[-2 - i] : undefined;
    if (!review && (i < 0 || rankOf(i) >= (history?.count ?? 0))) return api.burst();
    Object.assign(S, { hand: "open", handT: 0, openTo: 1, source: i });
    paste(16, drawCard(review ?? null, TW * 2, TH * 2));
    if (review) api.show(review);
    opts.onPick(review ? { id: review.id } : { rank: rankOf(i) });
    kick();
  };
  root.addEventListener("pointermove", move, { passive: true });
  root.addEventListener("pointerleave", leave);
  root.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", leave);
  root.addEventListener("click", click);
  const ro = new ResizeObserver(() => {
    resize();
    kick();
  });
  ro.observe(root);
  const io = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    last = performance.now();
    kick();
  });
  io.observe(root);
  const visible = () => {
    last = performance.now();
    kick();
  };
  document.addEventListener("visibilitychange", visible);
  const lost = (e: Event) => {
    e.preventDefault();
    dead = true;
    opts.onFail?.();
  };
  canvas.addEventListener("webglcontextlost", lost);

  const api: StageHandle = {
    setLevel(level) {
      if (level !== S.levelTo) S.wave = Math.max(S.wave, 2.5);
      S.levelTo = level;
      if (reduce) S.level = level;
      markLevel();
      kick();
    },
    setHistory(next) {
      history = next;
      lay();
      kick();
    },
    setWaiting(list) {
      wait(list);
      kick();
    },
    setOnly(rating) {
      S.only = rating;
      kick();
    },
    show(review) {
      const put = (img?: HTMLImageElement) => paste(16, drawCard(review, TW * 2, TH * 2, img));
      put();
      if (review.photo) photo(review.photo, put);
      kick();
    },
    setFlow(flow) {
      opts.flow = flow;
      kick();
    },
    setReviews(list) {
      const same = list.length === printed.length && list.every((r, i) => r.id === printed[i].id && r.title === printed[i].title);
      if (!same) print(list);
      if (!same) wait(waiting);
      kick();
    },
    setGather(on) {
      gather = on;
      kick();
    },
    setSpin(on) {
      S.spinTo = on ? 1 : 0;
      kick();
    },
    addReview(from, review) {
      if (reduce) return kick();
      if (review && !S.hand) {
        const k = waiting.findIndex((r) => r.id === review.id);
        api.show(review);
        root.setAttribute("data-busy", "");
        Object.assign(S, { hand: "land", handT: 0, source: k < 0 ? clamp(Math.floor(fillAt(S.levelTo)), 0, cells.length - 1) : -2 - k });
        return kick();
      }
      const [x, y] = from ? world(from.x, from.y) : [-wide * 1.15, tall * 0.4];
      S.from = [x, y, 1, from ? 1.1 : 0.5];
      S.comet = 0;
      splash = 1;
      kick();
    },
    burst() {
      if (!reduce) S.burstV = 4.6;
      kick();
    },
    wake() {
      cancelAnimationFrame(raf);
      last = performance.now();
      frame(last);
    },
    closeCard(joins) {
      if (S.hand !== "open" || !S.openTo) return;
      opts.onPick?.(null);
      S.openTo = 0;
      if (joins) S.source = clamp(Math.floor(fillAt(S.levelTo)) + 1, 0, cells.length - 1);
      kick();
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", visible);
      canvas.removeEventListener("webglcontextlost", lost);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", leave);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", leave);
      root.removeEventListener("click", click);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
  print(opts.reviews);
  lay();
  wait(opts.waiting ?? []);
  markLevel();
  resize();
  kick();
  return api;
}
