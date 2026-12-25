/**
 * The 3D stage: one small WebGL2 renderer with no dependencies.
 *
 * Layout lives in the page, not here. Inside the stage element:
 *  - [data-anchor="0|1|2"] boxes say where each 3D object sits and how big it is
 *  - [data-glass] elements become liquid glass panels
 * so CSS media queries place everything on phones and desktops alike.
 */
import { CARD_FS, CARD_VS, FULL_VS, GLASS_FS, MAX_PANELS, SKY_FS } from "./shaders";
import { GOLD, PAPER, clamp, envelope, parcel, qeuler, qrandom, qrot, reseed, rnd, rr, star, type CardPose, type Quat, type Vec3 } from "./shapes";

export type SceneName = "star" | "flow" | "vortex";
export interface StageReview {
  id: string;
  rating: number;
  title: string;
  body: string;
  author: string;
}
export interface StageOptions {
  scene: SceneName;
  reviews: StageReview[];
  /** How full the star is, 0 to 1. */
  level: number;
  /** Share of cards travelling between the objects of the "flow" scene, 0 to 1. */
  flow?: number;
  /** Vortex only: true pulls the cards out of the funnel and into the star. */
  gather?: boolean;
  onPick?: (review: StageReview | null) => void;
  onReady?: () => void;
  onFail?: () => void;
}
export interface StageHandle {
  setLevel(level: number): void;
  setFlow(flow: number): void;
  setReviews(reviews: StageReview[]): void;
  setGather(on: boolean): void;
  setSpin(on: boolean): void;
  /** Sends a stream of cards into the star from a point on screen. */
  addReview(from?: { x: number; y: number }): void;
  burst(): void;
  closeCard(): void;
  destroy(): void;
}

const UNIT = 100; // CSS pixels per world unit at the focal plane
const CAM = 9;
const TILES = 8;
type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

function compile(gl: WebGL2RenderingContext, vs: string, fs: string): Program {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
  const u: Program["u"] = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i)!.name;
    u[name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

/** Prints the store's own reviews onto the cards. Red = text, green = stars, blue = avatar. */
function drawAtlas(reviews: StageReview[], small: boolean) {
  const tw = small ? 256 : 512;
  const th = small ? 170 : 341;
  const c = document.createElement("canvas");
  c.width = tw * 4;
  c.height = th * 2;
  const x = c.getContext("2d")!;
  const u = tw / 512;
  const font = "Inter, -apple-system, 'Segoe UI', Arial, sans-serif";
  x.fillStyle = "#000";
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = "lighter";
  const starAt = (cx: number, cy: number, r: number) => {
    x.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const q = k % 2 ? r * 0.45 : r;
      x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
    }
    x.closePath();
    x.fill();
  };
  const cut = (text: string, width: number) => {
    let s = text;
    while (s && x.measureText(s).width > width) s = s.slice(0, -1);
    return s === text ? s : `${s.trimEnd()}…`;
  };
  for (let i = 0; i < TILES; i++) {
    const r = reviews.length ? reviews[i % reviews.length] : null;
    const ox = (i % 4) * tw;
    const oy = Math.floor(i / 4) * th;
    for (let s = 0; s < 5; s++) {
      x.fillStyle = r && s < r.rating ? "#0f0" : "rgb(0,45,0)";
      starAt(ox + (62 + s * 48) * u, oy + 66 * u, 22 * u);
    }
    if (!r) {
      x.fillStyle = "rgb(110,0,0)";
      for (const [y, w] of [[118, 300], [168, 420], [208, 360]]) x.fillRect(ox + 40 * u, oy + y * u, w * u, 16 * u);
      continue;
    }
    const body = (r.title ? r.body : r.body.replace(/^\S+(\s+\S+){0,3}\s*/, "")).replace(/\s+/g, " ");
    x.fillStyle = "#f00";
    x.font = `700 ${34 * u}px ${font}`;
    x.fillText(cut(r.title || r.body.split(/\s+/).slice(0, 4).join(" "), 430 * u), ox + 40 * u, oy + 140 * u);
    x.fillStyle = "rgb(215,0,0)";
    x.font = `400 ${27 * u}px ${font}`;
    const words = body.split(" ");
    let line = "";
    let row = 0;
    for (let w = 0; w < words.length && row < 2; w++) {
      const next = line ? `${line} ${words[w]}` : words[w];
      if (x.measureText(next).width > 425 * u && line) {
        x.fillText(row === 1 ? cut(`${line} ${words[w]}`, 415 * u) : line, ox + 40 * u, oy + (186 + row * 38) * u);
        row++;
        line = words[w];
      } else line = next;
    }
    if (row < 2 && line) x.fillText(cut(line, 425 * u), ox + 40 * u, oy + (186 + row * 38) * u);
    x.fillStyle = "#00f";
    x.beginPath();
    x.arc(ox + 62 * u, oy + 288 * u, 21 * u, 0, 7);
    x.fill();
    x.fillStyle = "rgb(200,0,0)";
    x.font = `700 ${25 * u}px ${font}`;
    x.fillText(cut(r.author, 340 * u), ox + 98 * u, oy + 297 * u);
  }
  return c;
}

export function createStage(root: HTMLElement, canvas: HTMLCanvasElement, options: StageOptions): StageHandle {
  const opts = { flow: 0.6, ...options };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = root.clientWidth < 640;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "default" });
  if (!gl) throw new Error("WebGL2 is not available");

  /* ---------- cards ---------- */
  const DRIFT = small ? 10 : 28;
  const COMET = 16;
  const BODY = opts.scene === "flow" ? (small ? 900 : 1650) : small ? 760 : 1400;
  const N = DRIFT + COMET + BODY;
  const data = new Float32Array(N * 4 * 5);
  const bodyPose: Array<{ p: Vec3; q: Quat; group: number }> = [];
  const put = (i: number, a: number[], aq: Quat, b: number[], bq: Quat, kind: number, ao: number, group: number, tile: number) => {
    data.set(a, i * 4);
    data.set(aq, (N + i) * 4);
    data.set(b, (2 * N + i) * 4);
    data.set(bq, (3 * N + i) * 4);
    data.set([kind, ao, group, tile], (4 * N + i) * 4);
  };
  reseed(11);
  const wide = root.clientWidth / UNIT / 2;
  const tall = root.clientHeight / UNIT / 2;
  for (let i = 0; i < DRIFT; i++) {
    const p = [rr(-wide, wide) * 1.1, rr(-tall, tall), rr(-5, -1.6), rr(1.7, 2.6)];
    put(i, p, qrandom(), p, qeuler(rr(-0.7, 0.7), rr(-0.9, 0.9), rr(-0.5, 0.5)), rnd() < 0.22 ? GOLD : PAPER, 0.8, 30, i % TILES);
  }
  for (let i = 0; i < COMET; i++) put(DRIFT + i, [0, 0, 0, 0], qrandom(), [0, 0, 0, rr(1.6, 2.8)], qrandom(), PAPER, 1, 20, i % TILES);

  const groups: CardPose[][] = [];
  let flowCards = 0;
  if (opts.scene === "flow") {
    flowCards = Math.round(BODY * 0.075);
    const each = Math.floor((BODY - flowCards) / 3);
    groups.push(parcel(each), envelope(each), star(BODY - flowCards - each * 2));
  } else groups.push(star(BODY).map((c) => (rnd() < 0.05 ? { ...c, kind: GOLD } : c)));
  let at = DRIFT + COMET;
  groups.forEach((cards, g) => {
    for (const c of cards) {
      const a = opts.scene === "vortex" ? [rnd(), rnd(), 0, rr(1.0, 1.9)] : [rr(-wide, wide) * 1.3, rr(-tall, tall) * 1.4, rr(-5, 3), rr(0.8, 1.3)];
      put(at, a, qrandom(), [...c.p, c.s], c.q, c.kind, c.ao, g, Math.floor(rnd() * TILES));
      bodyPose[at] = { p: c.p, q: c.q, group: g };
      at++;
    }
  });
  for (let i = 0; i < flowCards; i++) put(at++, [0, 0, 0, rr(1.7, 2.5)], qrandom(), [rnd(), rnd(), rnd(), (i + 0.5) / flowCards], qrandom(), PAPER, 1, 10 + (i % 2), i % TILES);

  /* ---------- GL ---------- */
  const cards = compile(gl, CARD_VS, CARD_FS);
  const sky = compile(gl, FULL_VS, SKY_FS);
  const glass = compile(gl, FULL_VS, GLASS_FS);
  const empty = gl.createVertexArray();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const verts: number[] = [];
  const index: number[] = [];
  for (let y = 0; y < 2; y++) for (let x = 0; x < 5; x++) verts.push((x / 4) * 2 - 1, y * 2 - 1);
  for (let x = 0; x < 4; x++) index.push(x, x + 1, x + 5, x + 1, x + 6, x + 5);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, 5, 0, gl.RGBA, gl.FLOAT, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const atlas = gl.createTexture();
  let printed = opts.reviews;
  const print = (list: StageReview[]) => {
    printed = list;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawAtlas(list, small));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension("EXT_texture_filter_anisotropic");
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  };
  print(printed);

  // Scene target: multisampled, then resolved to a texture with mipmaps for the frosted glass.
  const msaa = gl.createFramebuffer();
  const colorRb = gl.createRenderbuffer();
  const depthRb = gl.createRenderbuffer();
  const resolved = gl.createFramebuffer();
  const sceneTex = gl.createTexture();
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);

  let W = 0;
  let H = 0;
  let cssW = 1;
  let cssH = 1;
  let dpr = Math.min(devicePixelRatio || 1, small ? 1.75 : 1.6);
  const VP = new Float32Array(16);
  function resize() {
    const r = canvas.getBoundingClientRect();
    cssW = Math.max(1, r.width);
    cssH = Math.max(1, r.height);
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (w !== W || h !== H) {
      W = canvas.width = w;
      H = canvas.height = h;
      gl!.bindRenderbuffer(gl!.RENDERBUFFER, colorRb);
      gl!.renderbufferStorageMultisample(gl!.RENDERBUFFER, samples, gl!.RGBA8, W, H);
      gl!.bindRenderbuffer(gl!.RENDERBUFFER, depthRb);
      gl!.renderbufferStorageMultisample(gl!.RENDERBUFFER, samples, gl!.DEPTH_COMPONENT24, W, H);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, msaa);
      gl!.framebufferRenderbuffer(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.RENDERBUFFER, colorRb);
      gl!.framebufferRenderbuffer(gl!.FRAMEBUFFER, gl!.DEPTH_ATTACHMENT, gl!.RENDERBUFFER, depthRb);
      gl!.activeTexture(gl!.TEXTURE2);
      gl!.bindTexture(gl!.TEXTURE_2D, sceneTex);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, W, H, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR_MIPMAP_LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, resolved);
      gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, sceneTex, 0);
    }
    const f = CAM / (cssH / UNIT / 2);
    const near = 2;
    const far = 26;
    VP.fill(0);
    VP[0] = f / (cssW / cssH);
    VP[5] = f;
    VP[10] = (far + near) / (near - far);
    VP[11] = -1;
    VP[14] = (2 * far * near) / (near - far) - CAM * VP[10];
    VP[15] = CAM;
  }

  /* ---------- state ---------- */
  const S = {
    time: 0,
    t: reduce ? 1 : 0,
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
    drop: [0, 0, 0],
    dropV: 0,
    k: reduce ? 8 : 90,
    comet: 1,
    from: [0, 0, 0, 0.5],
    focus: -1,
    focusT: 0,
    focusTo: 0,
  };
  const gathers = opts.scene !== "vortex";
  let gather = opts.scene === "vortex" ? Boolean(opts.gather) : true;
  if (opts.scene === "vortex" && !gather) S.t = 0;
  const hover = new Float32Array(MAX_PANELS);
  const world = (x: number, y: number): [number, number] => [(x - cssW / 2) / UNIT, (cssH / 2 - y) / UNIT];
  const objects: Array<{ x: number; y: number; s: number; q: Quat }> = [];

  function measure() {
    const base = root.getBoundingClientRect();
    const anchors = root.querySelectorAll<HTMLElement>("[data-anchor]");
    const angle: Vec3[] = opts.scene === "flow" ? [[0.46, -0.6, 0.02], [0.12, -0.34, 0.07], [0.02, -0.28, 0.08]] : [[0.02, -0.3, 0.09]];
    objects.length = 0;
    anchors.forEach((a, i) => {
      const r = a.getBoundingClientRect();
      const [x, y] = world(r.left - base.left + r.width / 2, r.top - base.top + r.height / 2);
      const sway = Math.sin(S.time * 0.35 + i * 1.3) * 0.13;
      const e = angle[Math.min(i, angle.length - 1)];
      objects.push({
        x,
        y: y + Math.sin(S.time * 0.55 + i * 1.7) * 0.025,
        s: Math.min(r.width, r.height) / 2 / UNIT,
        q: qeuler(e[0] + S.tilt[1] * 0.24, e[1] + S.tilt[0] * 0.38 + sway, e[2] + Math.sin(S.time * 0.27 + i) * 0.03),
      });
    });
    while (objects.length < 3) objects.push(objects[0] ?? { x: 0, y: 0, s: 1, q: [0, 0, 0, 1] });
    return base;
  }

  function draw() {
    const g = gl!;
    const base = measure();
    const o = objects[0];
    const glow = [0.5 + (o.x * UNIT) / cssW, 0.5 + (o.y * UNIT) / cssH];
    g.bindFramebuffer(g.FRAMEBUFFER, msaa);
    g.viewport(0, 0, W, H);
    g.clear(g.DEPTH_BUFFER_BIT);
    g.enable(g.DEPTH_TEST);
    g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
    g.depthMask(false);
    g.useProgram(sky.p);
    g.bindVertexArray(empty);
    g.uniform2f(sky.u.uRes, W, H);
    g.uniform2f(sky.u.uGlow, glow[0], glow[1]);
    g.drawArrays(g.TRIANGLES, 0, 3);

    g.depthMask(true);
    g.enable(g.SAMPLE_ALPHA_TO_COVERAGE);
    g.useProgram(cards.p);
    g.bindVertexArray(vao);
    const u = cards.u;
    g.uniform1i(u.uData, 0);
    g.uniform1i(u.uAtlas, 1);
    g.uniformMatrix4fv(u.uVP, false, VP);
    g.uniform3f(u.uCam, 0, 0, CAM);
    g.uniform1i(u.uScene, opts.scene === "star" ? 0 : opts.scene === "flow" ? 1 : 2);
    g.uniform1f(u.uT, S.t);
    g.uniform1f(u.uTime, S.time);
    g.uniform1f(u.uLevel, S.level);
    g.uniform1f(u.uWave, S.wave);
    g.uniform1f(u.uBurst, S.burst);
    g.uniform1f(u.uAspect, cssW / cssH);
    g.uniform1f(u.uPtrOn, S.on);
    g.uniform2f(u.uPtr, S.ptr[0], S.ptr[1]);
    g.uniform1f(u.uSpin, S.spin);
    g.uniform1f(u.uFlow, opts.flow);
    g.uniform1f(u.uComet, S.comet);
    g.uniform4f(u.uFrom, S.from[0], S.from[1], S.from[2], S.from[3]);
    g.uniform1i(u.uFocus, S.focusT > 0.001 ? S.focus : -1);
    g.uniform1f(u.uFocusT, S.focusT);
    const spot = root.querySelector<HTMLElement>("[data-focus]")?.getBoundingClientRect();
    if (spot && spot.width) {
      const [fx, fy] = world(spot.left - base.left + spot.width / 2, spot.top - base.top + spot.height / 2);
      const z = 2.4;
      const near = (CAM - z) / CAM; // things closer to the camera look bigger, so shrink to match the page
      g.uniform4f(u.uFocusPose, fx * near, fy * near, z, (spot.width / UNIT / 0.15) * near);
    } else g.uniform4f(u.uFocusPose, 0, 0, 2.4, 14);
    const quiet: number[] = [];
    root.querySelectorAll<HTMLElement>("[data-quiet]").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (quiet.length < 8) quiet.push(((r.left - base.left + r.width / 2) / cssW) * 2 - 1, 1 - ((r.top - base.top + r.height / 2) / cssH) * 2, (r.width + 24) / cssW, (r.height + 20) / cssH);
    });
    while (quiet.length < 8) quiet.push(9, 9, 0, 0);
    g.uniform4fv(u.uQuiet, quiet);
    g.uniform4fv(u.uObj, objects.slice(0, 3).flatMap((b) => [b.x, b.y, 0, b.s]));
    g.uniform4fv(u.uRot, objects.slice(0, 3).flatMap((b) => b.q));
    g.uniform2f(u.uRes, W, H);
    g.uniform2f(u.uGlow, glow[0], glow[1]);
    g.uniform2f(u.uTilt, S.tilt[0], S.tilt[1]);
    g.drawElementsInstanced(g.TRIANGLES, index.length, g.UNSIGNED_SHORT, 0, N);

    g.bindFramebuffer(g.READ_FRAMEBUFFER, msaa);
    g.bindFramebuffer(g.DRAW_FRAMEBUFFER, resolved);
    g.blitFramebuffer(0, 0, W, H, 0, 0, W, H, g.COLOR_BUFFER_BIT, g.NEAREST);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.activeTexture(g.TEXTURE2);
    g.bindTexture(g.TEXTURE_2D, sceneTex);
    g.generateMipmap(g.TEXTURE_2D);

    g.disable(g.DEPTH_TEST);
    g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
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
  let dead = false;
  let frames = 0;
  let slow = 0.016;
  let ready = false;
  let splashAt = 0;
  function frame(now: number) {
    raf = 0;
    if (dead) return;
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
    S.level += (S.levelTo - S.level) * (S.t > 0.7 ? ease(1.7) : 0);
    S.wave += (1 - S.wave) * ease(0.9);
    S.spin += (S.spinTo - S.spin) * ease(2.5);
    S.k += (9 - S.k) * ease(2.2);
    S.burstV += (-S.burst * 60 - S.burstV * 9) * dt;
    S.burst = Math.max(-0.1, S.burst + S.burstV * dt);
    if (S.comet < 1) {
      S.comet = Math.min(1, S.comet + dt / 1.25);
      if (splashAt && S.comet > 0.8) {
        splashAt = 0;
        S.wave = 5;
        S.burstV = 1.5;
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
    S.focusT = clamp(S.focusT + ((S.focusTo ? 1 : -1) * dt) / 0.7, 0, 1);
    if (reduce) S.focusT = S.focusTo;
    draw();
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
  /** Finds the front-facing card closest to a point. */
  function pick(x: number, y: number) {
    let best = -1;
    let bestD = 26;
    bodyPose.forEach((b, i) => {
      const o = objects[b.group];
      const n = qrot(o.q, qrot(b.q, [0, 0, 1]));
      if (n[2] < 0.25) return;
      const r = qrot(o.q, b.p);
      const k = CAM / (CAM - r[2] * o.s);
      const d = Math.hypot((o.x + r[0] * o.s) * UNIT * k + cssW / 2 - x, cssH / 2 - (o.y + r[1] * o.s) * UNIT * k - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  }
  const click = (e: MouseEvent) => {
    if ((e.target as Element).closest("a, button, input, label, textarea, s-button, [data-glass]")) return;
    if (S.focusTo) return api.closeCard();
    if (!opts.onPick || !printed.length) return api.burst();
    const [x, y] = local(e);
    const i = pick(x, y);
    if (i < 0) return;
    S.focus = i;
    S.focusT = 0;
    S.focusTo = 1;
    opts.onPick(printed[data[(4 * N + i) * 4 + 3] % printed.length]);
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
  const io = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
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
      if (level !== S.levelTo) S.wave = Math.max(S.wave, 3);
      S.levelTo = level;
      kick();
    },
    setFlow(flow) {
      opts.flow = flow;
      kick();
    },
    setReviews(list) {
      const same = list.length === printed.length && list.every((r, i) => r.id === printed[i].id && r.title === printed[i].title);
      if (!same) print(list);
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
    addReview(from) {
      const [x, y] = from ? world(from.x, from.y) : [-wide * 1.15, tall * 0.4];
      S.from = [x, y, 1, from ? 1.1 : 0.5];
      if (reduce) return;
      S.comet = 0;
      splashAt = 1;
      kick();
    },
    burst() {
      if (!reduce) S.burstV = 5.2;
      kick();
    },
    closeCard() {
      if (S.focusTo) opts.onPick?.(null);
      S.focusTo = 0;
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
  resize();
  kick();
  return api;
}
