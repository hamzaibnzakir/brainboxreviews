/* BrainBox Reviews landing: one WebGL2 scene, no libraries.
   The same review cards form every object in the story:
   0 cloud, 1 star, 2 parcel, 3 envelope, 4 five stars, 5 review wall, 6 magnifier. */
(function () {
  "use strict";
  var canvas = document.getElementById("scene");
  if (!canvas) return;
  var root = document.documentElement;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var small = Math.min(innerWidth, screen.width || innerWidth) < 760;
  var gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, alpha: false, antialias: true, powerPreference: "high-performance" });
  if (!gl) { root.classList.add("no-gl"); return; }

  // ---------------------------------------------------------------- numbers
  var N = small ? 1250 : 2300, FORMS = 7, DRIFT = small ? 12 : 26, M = N - DRIFT;
  var CARD = small ? 1.3 : 1; // fewer, larger cards on phones
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function rr(a, b) { return a + (b - a) * rnd(); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function qmul(a, b) {
    return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  }
  function qaxis(x, y, z, a) { var s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; }
  function qeuler(x, y, z) { return qmul(qaxis(0, 0, 1, z), qmul(qaxis(0, 1, 0, y), qaxis(1, 0, 0, x))); }
  // Card orientation from its normal and an "up" hint.
  function qlook(n, up) {
    n = norm(n);
    var x = cross(up, n); if (Math.hypot(x[0], x[1], x[2]) < 1e-3) x = cross([0, 0, -1], n);
    x = norm(x); var y = cross(n, x);
    var m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = n[0], m12 = n[1], m22 = n[2], t = m00 + m11 + m22, s;
    if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
    if (m00 > m11 && m00 > m22) { s = Math.sqrt(1 + m00 - m11 - m22) * 2; return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
    if (m11 > m22) { s = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
    s = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
  }

  // ------------------------------------------------------------- formations
  var PAPER = 0, GOLD = 1, IRIS = 2, LIT = 3; // LIT + i: star i of five, gold once it's rated
  var data = new Float32Array(N * 4 * FORMS * 3);
  function put(form, i, p) {
    var o = (form * 3 * N + i) * 4, w = N * 4;
    data[o] = p.p[0]; data[o + 1] = p.p[1]; data[o + 2] = p.p[2]; data[o + 3] = p.s;
    data[o + w] = p.q[0]; data[o + w + 1] = p.q[1]; data[o + w + 2] = p.q[2]; data[o + w + 3] = p.q[3];
    data[o + 2 * w] = p.k; data[o + 2 * w + 1] = p.ao === undefined ? 1 : p.ao;
  }
  function pt(p, n, k, s, o) {
    o = o || {};
    var j = o.jitter === undefined ? 0.05 : o.jitter, lift = o.lift === undefined ? rnd() * 0.02 : o.lift;
    n = norm(n);
    var q = qmul(qlook(n, o.up || [0, 1, 0]), qeuler(rr(-j, j) - (o.shingle || 0), rr(-j, j), rr(-j, j) * (o.roll || 1)));
    return { p: [p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift], q: q, s: s, k: k, ao: o.ao === undefined ? 0.8 + rnd() * 0.2 : o.ao };
  }
  function sdStar(x, y, r, rf) {
    var kx = 0.809016994375, ky = -0.587785252292, d;
    x = Math.abs(x);
    d = Math.max(kx * x + ky * y, 0); x -= 2 * d * kx; y -= 2 * d * ky;
    d = Math.max(-kx * x + ky * y, 0); x += 2 * d * kx; y -= 2 * d * ky;
    x = Math.abs(x); y -= r;
    var bx = rf * -ky, by = rf * kx - 1, h = clamp((x * bx + y * by) / (bx * bx + by * by), 0, r);
    return Math.hypot(x - bx * h, y - by * h) * Math.sign(y * bx - x * by);
  }
  // A puffy star, both sides, covered evenly (area-weighted low-discrepancy points).
  function star(count, R, center, kind, s, opts) {
    opts = opts || {};
    var out = [], T = 0.36, W = 0.42, n = 0, rnds = 0.13;
    function height(x, y) { var i = -(sdStar(x, y, 0.86, 0.46) - rnds); if (i <= 0) return 0; var u = 1 - Math.min(i / W, 1); return T * Math.sqrt(1 - u * u); }
    var a1 = 0.7548776662, a2 = 0.5698402909;
    while (out.length < count && n < count * 60) {
      n++;
      var x = ((0.5 + a1 * n) % 1) * 2.1 - 1.05, y = ((0.5 + a2 * n) % 1) * 2.1 - 1.05;
      if (sdStar(x, y, 0.86, 0.46) - rnds > -0.012) continue;
      var e = 0.035, h = height(x, y), dx = (height(x + e, y) - height(x - e, y)) / (2 * e), dy = (height(x, y + e) - height(x, y - e)) / (2 * e);
      var slope = Math.sqrt(1 + dx * dx + dy * dy);
      if (((n * 0.6180339887) % 1) > Math.min(slope, 3.2) / 3.2) continue;
      var side = opts.front ? 1 : (n % 5 < 3 ? 1 : -1), nn = [-dx, -dy, side];
      var lift = rnd();
      out.push(pt([center[0] + x * R, center[1] + y * R, center[2] + side * h * R], nn, typeof kind === "function" ? kind(x, y) : kind, s,
        { jitter: 0.06, roll: 4, shingle: 0.12, lift: lift * 0.04 * R, ao: 0.74 + 0.26 * lift }));
    }
    return out;
  }
  // Cards laid in rows on a flat rectangle.
  function sheet(o, u, v, hu, hv, step, kind, s, opts) {
    var out = [], n = cross(u, v), cols = Math.max(1, Math.round((2 * hu) / (0.15 * step))), rows = Math.max(1, Math.round((2 * hv) / (0.1 * step)));
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var a = ((c + 0.5 + (r % 2 ? 0.22 : -0.22)) / cols) * 2 - 1, b = ((r + 0.5) / rows) * 2 - 1;
      a = clamp(a, -1, 1);
      if (opts && opts.keep && !opts.keep(a, b)) continue;
      var k = typeof kind === "function" ? kind(a * hu, b * hv) : kind;
      var px = clamp(a * hu, 0.074 * s - hu, hu - 0.074 * s), py = clamp(b * hv, 0.049 * s - hv, hv - 0.049 * s);
      out.push(pt([o[0] + u[0] * px + v[0] * py, o[1] + u[1] * px + v[1] * py, o[2] + u[2] * px + v[2] * py], n, k, s,
        { up: v, jitter: 0.022, shingle: 0.06, lift: rnd() * 0.012 }));
    }
    return out;
  }
  function flapEdge(w, h, step, s) {
    var out = [], len = Math.hypot(w, h * 1.1), n = Math.round(len / (0.1 * step));
    [-1, 1].forEach(function (d) {
      for (var row = 0; row < 2; row++) for (var i = 0; i < n; i++) {
        var f = (i + 0.5) / n, up = norm([-d * h * 1.1, w, 0]);
        out.push(pt([d * w * f * 0.96 + up[0] * (0.05 + row * 0.07) * s, -0.1 * h + 1.1 * h * f * 0.96 + up[1] * (0.05 + row * 0.07) * s, 0.115], [0, 0, 1], IRIS, s, { up: up, jitter: 0.02, shingle: 0.05, lift: rnd() * 0.014 }));
      }
    });
    return out.filter(function (p) { return p.p[1] < h - 0.04 * s && Math.abs(p.p[0]) < w - 0.06 * s; });
  }
  // Generate at a finer and finer spacing until the object uses (almost) every card.
  function fit(make) { var k = 0.5, l; do { l = make(k); k *= 1.04; } while (l.length > M && k < 6); return l; }
  function assign(form, list, keepOrder) {
    if (!keepOrder) {
      list.forEach(function (p) { p.o = p.p[1] + p.p[0] * 0.35 + rnd() * 0.5; });
      list.sort(function (a, b) { return a.o - b.o; });
    }
    for (var i = 0; i < M; i++) {
      var p = list[Math.floor((i * list.length) / M)], prev = i && Math.floor(((i - 1) * list.length) / M) === Math.floor((i * list.length) / M);
      if (prev) p = { p: [p.p[0] + rr(-0.012, 0.012), p.p[1] + rr(-0.012, 0.012), p.p[2] - 0.012], q: p.q, s: p.s * 0.98, k: p.k, ao: 0.6 };
      put(form, DRIFT + i, p);
    }
  }

  function word(txt, kindOf, H, depth, s) {
    var c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }), R = 220;
    if (typeof txt === "function") { c.width = 620; c.height = 540; x.fillStyle = "#fff"; txt(x); }
    else {
      var font = "800 " + R + "px Bri"; x.font = font; x.letterSpacing = "14px"; var w = Math.ceil(x.measureText(txt).width) + 40; c.width = w; c.height = R * 1.1;
      x.font = font; x.letterSpacing = "14px"; x.fillStyle = "#fff"; x.textBaseline = "alphabetic"; x.fillText(txt, 20, R * 0.9);
    }
    var d = x.getImageData(0, 0, c.width, c.height).data, top = c.height, bot = 0;
    function on(u, v) { u |= 0; v |= 0; return u >= 0 && v >= 0 && u < c.width && v < c.height && d[(v * c.width + u) * 4 + 3] > 127; }
    for (var v = 0; v < c.height; v++) for (var u = 0; u < c.width; u += 3) if (on(u, v)) { top = Math.min(top, v); bot = Math.max(bot, v); }
    var k = H / (bot - top), cx = c.width / 2, cy = (top + bot) / 2, base = kindOf;
    if (typeof txt === "function") kindOf = function (px, py) { var o = ((Math.round(cy - py / k)) * c.width + Math.round(px / k + cx)) * 4; return d[o] < 120 ? IRIS : d[o + 2] < 120 ? GOLD : PAPER; };
    return fit(function (st) {
      var out = [], sx = 0.1 * st * s / k, sy = 0.066 * st * s / k, r = 0;
      [1, -1].forEach(function (side) { r = 0; var m = side > 0 ? 1 : 1.7; for (var v = top; v <= bot; v += sy * m) { r++; for (var u = (r % 2) * sx * m * 0.5; u < c.width; u += sx * m) if (on(u, v)) out.push(pt([(u - cx) * k, (cy - v) * k, side * depth], [0, 0, side], kindOf((u - cx) * k, (cy - v) * k), s * (side > 0 ? 1 : 1.5), { jitter: 0.05, shingle: 0.09, lift: rnd() * 0.03 })); } });
      var e = Math.max(2, sy * 0.8);
      for (var v2 = top; v2 <= bot; v2 += e) for (var u2 = 0; u2 < c.width; u2 += e) if (on(u2, v2)) {
        var gx = 0, gy = 0; for (var a = 0; a < 12; a++) { var ca = Math.cos(a * 0.5236), sa = Math.sin(a * 0.5236); if (!on(u2 + ca * e * 1.1, v2 + sa * e * 1.1)) { gx += ca; gy += sa; } }
        if (Math.hypot(gx, gy) < 0.7) continue;
        for (var z = -1; z <= 1; z++) out.push(pt([(u2 - cx) * k, (cy - v2) * k, z * depth * 0.66], [gx, -gy, 0], IRIS, s, { up: [0, 0, 1], jitter: 0.05, lift: 0 }));
      }
      return out;
    });
  }
  function build() {
    var i, S = CARD, cloud = [];
    for (i = 0; i < M; i++) cloud.push({ p: [rr(-5, 5), rr(-3.2, 3.2), rr(-6, 3.4)], q: norm4([rr(-1, 1), rr(-1, 1), rr(-1, 1), rr(-1, 1)]), s: S * rr(0.8, 1.3), k: rnd() < 0.5 ? GOLD : PAPER });
    assign(0, cloud);
    assign(1, star(M, 1, [0, 0, 0], function () { return rnd() < 0.055 ? PAPER : GOLD; }, S * 1.12));
    // parcel: six sheets, iris tape, one gold star sticker
    var a = 0.66, tape = function (x) { return Math.abs(x) < 0.1 ? IRIS : PAPER; };
    var sticker = star(Math.round(M * 0.07), 0.2, [0.36, 0.3, a + 0.03], GOLD, S * 0.62, { front: true });
    assign(2, fit(function (k) {
      return [].concat(sheet([0, 0, a], [1, 0, 0], [0, 1, 0], a, a, k, tape, S * 1.05), sheet([0, 0, -a], [-1, 0, 0], [0, 1, 0], a, a, k * 1.5, PAPER, S * 1.4),
        sheet([0, a, 0], [1, 0, 0], [0, 0, -1], a, a, k, tape, S * 1.05), sheet([0, -a, 0], [1, 0, 0], [0, 0, 1], a, a, k * 1.5, PAPER, S * 1.4),
        sheet([a, 0, 0], [0, 0, -1], [0, 1, 0], a, a, k, PAPER, S * 1.05), sheet([-a, 0, 0], [0, 0, 1], [0, 1, 0], a, a, k, PAPER, S * 1.05), sticker);
    }));
    // envelope: body, iris flap, gold star seal
    var w = 1.08, h = 0.7, seal = star(Math.round(M * 0.1), 0.24, [0, -0.06, 0.17], GOLD, S * 0.7, { front: true });
    assign(3, fit(function (k) {
      return [].concat(sheet([0, 0, 0.03], [1, 0, 0], [0, 1, 0], w, h, k, PAPER, S * 1.05), sheet([0, 0, -0.05], [-1, 0, 0], [0, 1, 0], w, h, k * 1.4, PAPER, S * 1.3),
        sheet([0, 0, 0.09], [1, 0, 0], [0, 1, 0], w, h, k, IRIS, S * 1.05, { keep: function (x, y) { return y > Math.abs(x) * 1.02 + 0.03; } }), flapEdge(w, h, k, S * 1.05), seal);
    }));
    var five = [];
    for (i = 0; i < 5; i++) five = five.concat(star(Math.floor(M / 5), 0.47, [(i - 2) * 0.95, 0, 0], LIT + i, S * (small ? 0.72 : 0.74)));
    assign(4, five, true);
    // wall: a curved wall of large, readable cards; the rest wait in stacks behind them
    var wall = [], RAD = 3.4, st = 4.3;
    for (var r = -4; r <= 4; r++) for (var c = -7; c <= 7; c++) {
      var th = (c + (r % 2 ? 0.5 : 0)) * 0.205;
      wall.push(pt([Math.sin(th) * RAD, r * 0.475, RAD - Math.cos(th) * RAD - 0.7], [-Math.sin(th), 0, Math.cos(th)], rnd() < 0.13 ? IRIS : PAPER, st, { jitter: 0.045, lift: rnd() * 0.08, ao: 1 }));
    }
    var per = Math.ceil(M / wall.length), stack = [];
    wall.forEach(function (p) { for (var z = 0; z < per; z++) stack.push({ p: [p.p[0], p.p[1], p.p[2] - z * 0.02], q: p.q, s: p.s * (z ? 0.97 : 1), k: p.k, ao: z ? 0.45 : 1 }); });
    assign(5, stack, true);
    // magnifier: ring, handle, star in the lens
    var lens = [], ring = Math.round(M * 0.58), hand = Math.round(M * 0.2);
    for (i = 0; i < ring; i++) {
      var A = ((i * 0.7548776662) % 1) * 6.28318, B = ((i * 0.5698402909) % 1) * 6.28318, nr = [Math.cos(A) * Math.cos(B), Math.sin(A) * Math.cos(B), Math.sin(B)];
      lens.push(pt([-0.18 + Math.cos(A) * (0.68 + 0.115 * Math.cos(B)), 0.18 + Math.sin(A) * (0.68 + 0.115 * Math.cos(B)), 0.115 * Math.sin(B)], nr, PAPER, S * 0.78, { up: [-Math.sin(A), Math.cos(A), 0], jitter: 0.08 }));
    }
    for (i = 0; i < hand; i++) {
      var L = (i * 0.7548776662) % 1, G = ((i * 0.5698402909) % 1) * 6.28318, ax = [0.7071, -0.7071, 0], sd = [0.7071, 0.7071, 0];
      var nh = [sd[0] * Math.cos(G), sd[1] * Math.cos(G), Math.sin(G)], ll = 0.82 + L * 0.68;
      lens.push(pt([-0.18 + ax[0] * ll + nh[0] * 0.13, 0.18 + ax[1] * ll + nh[1] * 0.13, nh[2] * 0.13], nh, IRIS, S * 0.78, { up: ax, jitter: 0.06 }));
    }
    assign(6, lens.concat(star(M - ring - hand, 0.4, [-0.18, 0.18, 0], GOLD, S * 0.72)));
    Object.keys(window.SHAPES || {}).forEach(function (f) { var o = window.SHAPES[f], K = { p: PAPER, g: GOLD, i: IRIS }; assign(+f, word(o.t, function () { return rnd() < 0.05 ? K[o.dot || "g"] : K[o.k || "p"]; }, o.h || 1.5, o.d || 0.22, o.s || 0.62)); });
    // a few loose cards drift around every scene (negative scale = placed in world space)
    for (i = 0; i < DRIFT; i++) {
      var front = i % 6 === 0, p = { p: [small ? rr(-1.4, 1.4) : rr(0.1, 4), small ? rr(0.7, 2.2) : rr(-2, 2), front ? rr(0.6, 1.6) : rr(-4.5, -1.6)], q: qeuler(rr(-0.7, 0.7), rr(-0.9, 0.9), rr(-0.5, 0.5)), s: -S * (front ? 2.2 : 3), k: rnd() < 0.24 ? GOLD : PAPER, ao: 0.8 };
      if (front) { p.p[0] = rr(1.5, 2.4) * (small ? 0.4 : 1); p.p[1] = (i % 12 && !small ? -1 : 1) * rr(0.7, 1.3); };
      for (var f = 0; f < FORMS; f++) put(f, i, { p: [p.p[0] + rr(-0.5, 0.5), p.p[1] + rr(-0.6, 0.6) * (small ? 0.4 : 1), p.p[2]], q: norm4([p.q[0] + rr(-0.2, 0.2), p.q[1] + rr(-0.2, 0.2), p.q[2], p.q[3]]), s: p.s, k: p.k, ao: p.ao });
    }
  }
  function norm4(q) { var l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }

  // ----------------------------------------------- what's printed on a card
  function atlas() {
    var tw = small ? 256 : 512, th = small ? 170 : 341, c = document.createElement("canvas"), x, i;
    c.width = tw * 4; c.height = th * 2;
    x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = "lighter";
    var u = tw / 512, T = [[5, "Softer than expected", "Washed it five times and", "it still looks new.", "Sarah M."], [5, "Bought it twice", "One for home and one for", "my desk at work.", "Tunde A."],
      [4, "Good value", "Runs slightly small, but", "the quality is there.", "Kim L."], [5, "Perfect gift", "My sister asked where I", "got it. Ordering again.", "Marco R."],
      [5, "Exactly as pictured", "Colour matches the photos", "and it arrived early.", "Aisha K."], [3, "Decent", "Nice mug, the box was", "a little dented.", "Brian S."],
      [5, "So happy with this", "Feels solid in the hand.", "Keeps coffee warm.", "Lena P."], [4, "Lovely colour", "Deep violet, a bit darker", "than on my screen.", "Yuki O."]];
    function starPath(cx, cy, r) { x.beginPath(); for (var k = 0; k < 10; k++) { var a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); x.fill(); }
    for (i = 0; i < 8; i++) {
      var ox = (i % 4) * tw, oy = Math.floor(i / 4) * th, t = T[i];
      for (var s = 0; s < 5; s++) { x.fillStyle = s < t[0] ? "#0f0" : "rgb(0,45,0)"; starPath(ox + (62 + s * 48) * u, oy + 66 * u, 22 * u); }
      x.fillStyle = "#f00"; x.font = "700 " + 34 * u + "px Arial, sans-serif"; x.fillText(t[1], ox + 40 * u, oy + 140 * u, 430 * u);
      x.fillStyle = "rgb(165,0,0)"; x.font = "400 " + 29 * u + "px Arial, sans-serif"; x.fillText(t[2], ox + 40 * u, oy + 186 * u, 430 * u); x.fillText(t[3], ox + 40 * u, oy + 224 * u, 430 * u);
      x.fillStyle = "#00f"; x.beginPath(); x.arc(ox + 62 * u, oy + 284 * u, 21 * u, 0, 7); x.fill();
      x.fillStyle = "rgb(200,0,0)"; x.font = "700 " + 25 * u + "px Arial, sans-serif"; x.fillText(t[4], ox + 98 * u, oy + 293 * u);
    }
    return c;
  }

  // ---------------------------------------------------------------- shaders
  var VS = "#version 300 es\nprecision highp float;precision highp int;\n" +
    "layout(location=0) in vec2 aQ;uniform highp sampler2D uData;uniform mat4 uVP;uniform vec3 uCam;" +
    "uniform int uA,uB;uniform float uT,uTime,uLit,uBurst,uAspect,uPtrOn;uniform vec2 uPtr;" +
    "uniform vec4 uPA,uPB,uRA,uRB;" + // xyz offset + scale, rotation quaternion
    "out vec2 vUV;out vec3 vN;out vec3 vW;flat out vec4 vK;flat out float vTile;" +
    "vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}" +
    "vec4 qm(vec4 a,vec4 b){return vec4(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz));}" +
    "vec4 qa(vec3 a,float t){return vec4(a*sin(t*.5),cos(t*.5));}" +
    "float h(float n){return fract(sin(n*12.9898)*43758.5453);}" +
    "vec2 kind(float k){if(k<.5)return vec2(0.);if(k<1.5)return vec2(1.,0.);if(k<2.5)return vec2(0.,1.);" +
    "float i=k-3.;float l=smoothstep(i+.15,i+.75,uLit);return vec2(l,1.-l);}" +
    "void main(){int i=gl_InstanceID;float id=float(i);float s1=h(id+1.),s2=h(id+37.),s3=h(id+91.);" +
    "vec4 a0=texelFetch(uData,ivec2(i,uA*3),0),a1=texelFetch(uData,ivec2(i,uA*3+1),0),a2=texelFetch(uData,ivec2(i,uA*3+2),0);" +
    "vec4 b0=texelFetch(uData,ivec2(i,uB*3),0),b1=texelFetch(uData,ivec2(i,uB*3+1),0),b2=texelFetch(uData,ivec2(i,uB*3+2),0);" +
    "bool free=a0.w<0.;" +
    "vec3 pa=free?a0.xyz:uPA.xyz+rot(uRA,a0.xyz*uPA.w);vec3 pb=free?b0.xyz:uPB.xyz+rot(uRB,b0.xyz*uPB.w);" +
    "float sa=free?-a0.w*.62:a0.w*uPA.w,sb=free?-b0.w*.62:b0.w*uPB.w;" +
    "vec4 qA=free?a1:qm(uRA,a1),qB=free?b1:qm(uRB,b1);if(dot(qA,qB)<0.)qB=-qB;" +
    "float d=s1*.42;float t=clamp((uT-d)/.58,0.,1.);t=t*t*(3.-2.*t);float air=sin(t*3.14159);" +
    "vec3 ax=normalize(vec3(s1-.5,s2-.5,s3-.5)+.001);" +
    "vec4 q=normalize(mix(qA,qB,t));q=qm(qa(ax,air*(2.2+s2*2.4)),q);" +
    "vec3 c=mix(pa,pb,t);c+=air*vec3((s2-.5)*1.5,(s3-.35)*1.1,.35+s1*1.15);" +
    "if(free){float w=uTime*(.16+s2*.14)+s1*6.28;c+=vec3(sin(w)*.16,cos(w*.8)*.2,0.);q=qm(qa(ax,sin(w)*.35),q);}" +
    "float s=mix(sa,sb,t)*(1.-.18*air);vec3 n=rot(q,vec3(0.,0.,1.));" +
    // cursor parts the cards; a tap throws them outward and back
    "vec4 cp=uVP*vec4(c,1.);vec2 nd=(cp.xy/cp.w-uPtr)*vec2(uAspect,1.);float e=exp(-dot(nd,nd)*16.)*uPtrOn*(free?0.:1.);" +
    "c+=n*e*(.10+.30*s2)+vec3(normalize(nd+.0001),0.)*e*.08;q=qm(qa(normalize(vec3(-nd.y,nd.x,.001)),e*(.5+.6*s3)),q);" +
    "if(!free){c+=(normalize(c-uPA.xyz+.001)*(.5+s2*1.5)+vec3(0.,0.,s3))*uBurst;q=qm(qa(ax,uBurst*4.*s1),q);}" +
    "vec2 l=aQ*vec2(.075,.05)*s;float bend=.25*air+.25*e+uBurst*.3+(free?.22:.03);" +
    "vec3 lp=vec3(l,-bend*aQ.x*aQ.x*.05*s);vec3 w=c+rot(q,lp);" +
    "vN=rot(q,normalize(vec3(bend*aQ.x*1.2,0.,1.)));vW=w;vUV=aQ*.5+.5;vec2 k=mix(kind(a2.x),kind(b2.x),t);" +
    "vK=vec4(k,mix(a2.y,b2.y,t),s2);vTile=floor(s3*7.999);gl_Position=uVP*vec4(w,1.);}";
  var COMMON = "vec3 sky(vec2 uv,vec2 g,float asp){vec2 p=(uv-g)*vec2(asp,1.);float r=length(p);" +
    "vec3 c=mix(vec3(.150,.070,.40),vec3(.052,.026,.155),smoothstep(0.,1.15,r));c+=vec3(.16,.09,.34)*exp(-r*r*3.2)*.55;return c;}" +
    "float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}";
  var FS = "#version 300 es\nprecision highp float;in vec2 vUV;in vec3 vN;in vec3 vW;flat in vec4 vK;flat in float vTile;" +
    "uniform sampler2D uAtlas;uniform vec3 uCam;uniform vec2 uRes,uGlow;out vec4 o;" + COMMON +
    // a small studio: big softbox upper left, strip light right, violet floor
    "vec3 env(vec3 r){vec3 c=mix(vec3(.10,.045,.26),vec3(.55,.47,.62),smoothstep(-.7,.9,r.y));" +
    "float b=smoothstep(.28,.0,abs(r.x+.42)-.26)*smoothstep(.22,.0,abs(r.y-.52)-.24)*step(0.,r.z+.2);c+=vec3(1.7,1.55,1.32)*b;" +
    "c+=vec3(.75,.6,1.15)*smoothstep(.16,.0,abs(r.x-.8)-.06)*smoothstep(.7,.0,abs(r.y))*.8;return c;}" +
    "void main(){vec2 p=(vUV-.5)*vec2(1.5,1.);vec2 q=abs(p)-vec2(.75,.5)+.085;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.085;" +
    "float aa=max(fwidth(d),.002);float a=clamp(.5-d/aa,0.,1.);if(a<.04)discard;" +
    "vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);vec3 v=normalize(uCam-vW);" +
    "vec2 uv=vec2(vUV.x,1.-vUV.y);uv=(uv+vec2(mod(vTile,4.),floor(vTile/4.)))/vec2(4.,2.);vec3 ink=gl_FrontFacing?texture(uAtlas,uv).rgb:vec3(0.);" +
    "float g=vK.x,r=vK.y,pa=1.-max(g,r);float vary=.93+.12*vK.w;" +
    "vec3 paper=vec3(.93,.885,.80)*vary,gold=mix(vec3(1.,.67,.12),vec3(1.,.79,.27),vK.w),iris=vec3(.40,.32,.92)*vary;" +
    "vec3 base=paper*pa+gold*g+iris*r;" +
    "vec3 txt=vec3(.11,.06,.27)*pa+vec3(.42,.19,.01)*g+vec3(.93,.90,1.)*r;vec3 st=vec3(.94,.55,.05)*pa+vec3(.55,.24,.0)*g+vec3(1.,.70,.2)*r;" +
    "vec3 av=vec3(.40,.32,.90)*pa+vec3(.72,.36,.03)*g+vec3(.70,.64,1.)*r;" +
    "float str=mix(.9,.62,g);base=mix(base,txt,ink.r*str);base=mix(base,st,ink.g*str);base=mix(base,av,ink.b*str*.9);" +
    "vec3 L=normalize(vec3(-.55,.78,.72));float df=clamp(dot(n,L)*.72+.28,0.,1.);float bk=clamp(dot(n,normalize(vec3(.9,.1,-.25))),0.,1.);" +
    "vec3 R=reflect(-v,n);float fr=pow(1.-clamp(dot(n,v),0.,1.),4.);" +
    "vec3 matte=base*(vec3(.27,.22,.33)+vec3(1.16,1.07,.90)*df)+vec3(.30,.20,.75)*bk*.35;" +
    "vec3 metal=base*(vec3(.30,.20,.24)+vec3(.72,.62,.50)*df)+env(R)*mix(gold,vec3(1.,.93,.82),.18+fr*.6)*.46+vec3(.35,.2,.8)*bk*.25;" +
    "vec3 c=mix(matte+env(R)*fr*.22,metal,g);c*=mix(.66,1.,smoothstep(0.,.055,-d));c*=vK.z;" +
    "float z=length(uCam-vW);vec3 bg=sky(gl_FragCoord.xy/uRes,uGlow,uRes.x/uRes.y);c=mix(c,bg,smoothstep(6.6,12.5,z)*.92);" +
    "float m=max(max(c.r,c.g),c.b);c=c/(1.+m*.14)*1.1;m=max(max(c.r,c.g),c.b);if(m>1.)c=mix(c/m,vec3(1.,.93,.66),clamp((m-1.)*1.3,0.,.62));o=vec4(c,a);}";
  var BV = "#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,.9999,1.);}";
  var BF = "#version 300 es\nprecision highp float;uniform vec2 uRes,uGlow;out vec4 o;" + COMMON +
    "void main(){vec2 uv=gl_FragCoord.xy/uRes;vec3 c=sky(uv,uGlow,uRes.x/uRes.y);c+=(hash(gl_FragCoord.xy)-.5)*.014;o=vec4(c,1.);}";
  function program(vs, fs) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) { var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    return { p: p, u: u };
  }

  var cards, back, vao, indices, empty;
  function setup() {
    cards = program(VS, FS); back = program(BV, BF); empty = gl.createVertexArray();
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    var v = [], ix = [], cx = 5, cy = 2; // a few columns so cards can bend
    for (var y = 0; y < cy; y++) for (var x = 0; x < cx; x++) v.push((x / (cx - 1)) * 2 - 1, (y / (cy - 1)) * 2 - 1);
    for (y = 0; y < cy - 1; y++) for (x = 0; x < cx - 1; x++) { var a = y * cx + x; ix.push(a, a + 1, a + cx, a + 1, a + cx + 1, a + cx); }
    indices = ix.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, FORMS * 3, 0, gl.RGBA, gl.FLOAT, data);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST); });
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas()); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var an = gl.getExtension("EXT_texture_filter_anisotropic"); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }

  // ----------------------------------------------------- camera & placement
  var W = 1, H = 1, aspect = 1, CAM = 6.4, FOV = 0.56, dpr = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.75), VP = new Float32Array(16);
  function resize() {
    var r = canvas.getBoundingClientRect(); aspect = r.width / Math.max(1, r.height);
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); }
    room = clamp((document.querySelector("#hero h1").getBoundingClientRect().top + scrollY) / Math.max(1, r.height), 0.3, 0.6);
    var f = 1 / Math.tan(FOV / 2), n = 0.3, fr = 30; VP.fill(0);
    VP[0] = f / aspect; VP[5] = f; VP[10] = (fr + n) / (n - fr); VP[11] = -1; VP[14] = (2 * fr * n) / (n - fr) + CAM * -((fr + n) / (n - fr)); VP[15] = CAM;
    dirty = true;
  }
  var room = 0.48; // share of a phone screen left above the headline
  // stops: hero star, parcel, envelope, five stars, wall, magnifier, closing star
  var FORM = window.SEQ || [1, 2, 3, 4, 5, 6, 1];
  function place(stop) {
    var vh = 2 * CAM * Math.tan(FOV / 2), vw = vh * aspect, tall = aspect < 0.95, x, y, s, r;
    if (tall) {
      y = vh * 0.2; x = 0; s = Math.min(vw * 0.44, vh * 0.2);
      if (stop === 0) { x = vw * 0.12; y = vh * (0.5 - room * 0.53); s = Math.min(vw * 0.66, vh * room * 0.56); }
      if (stop === 1) { y = vh * 0.15; x = vw * 0.02; s = Math.min(vw * 0.41, vh * 0.22); }
      if (stop === 2) y = vh * 0.22;
      if (stop === 5) { y = vh * 0.255; s = Math.min(vw * 0.42, vh * 0.165); }
      if (stop === 3) s = Math.min(vw * 0.185, vh * 0.12);
      if (stop === 4) { s = vw * 0.42; y = vh * 0.22; }
      if (stop === 6) { x = vw * 0.06; y = vh * 0.235; s = Math.min(vw * 0.52, vh * 0.225); }
    } else {
      x = vw * 0.21; y = 0; s = vh * 0.33;
      if (stop === 0) { x = vw * 0.215; y = -vh * 0.015; s = Math.min(vh * 0.54, vw * 0.31); x = vw * 0.5 - s * 0.86; }
      if (stop === 2) s = Math.min(vh * 0.33, vw * 0.21);
      if (stop === 3) { s = Math.min(vh * 0.19, vw * 0.1); x = vw * 0.225; }
      if (stop === 4) { s = vh * 0.34; x = vw * 0.25; }
      if (stop === 5) s = vh * 0.36;
      if (stop === 6) { s = Math.min(vh * 0.44, vw * 0.25); x = vw * 0.5 - s * 1.08; y = vh * 0.05; }
    }
    r = [[0.02, -0.34, 0.1], [0.5, -0.62, 0.02], [0.16, -0.36, 0.08], [0.1, -0.16, 0], [0.02, -0.12, 0.02], [0.1, -0.3, 0], [0.04, 0.1, -0.06]][stop];
    if (window.PLACE) return window.PLACE(stop, vw, vh, { x: x, y: y, s: s, r: r });
    return { x: x, y: y, s: s, r: r };
  }

  // ------------------------------------------------------------------ state
  var S = { target: 0, p: 0, intro: reduce ? 1 : 0, burst: 0, burstV: 0, ptr: [9, 9], ptrT: [9, 9], on: 0, onT: 0, tilt: [0, 0], time: 0 };
  var visible = true, raf = 0, last = 0, dirty = true, slow = 0, frames = 0;
  function smooth(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function draw() {
    var p = S.p, i = Math.min(Math.floor(p), 5), f = p - i, t = smooth(0.14, 0.86, f), A = i, B = i + 1, fa = FORM[A], fb = FORM[B], a = place(A), b = place(B);
    if (p < 0.001 && S.intro < 1) { fa = 0; fb = 1; b = a; t = 1 - Math.pow(1 - S.intro, 2.4); a = { x: 0, y: 0, s: 1, r: [0, 0, 0] }; }
    var sway = Math.sin(S.time * 0.35) * 0.12, bob = Math.sin(S.time * 0.55) * 0.025;
    function rq(o) { return qeuler(o.r[0] + S.tilt[1] * 0.22, o.r[1] + S.tilt[0] * 0.34 + sway, o.r[2]); }
    var gx = a.x + (b.x - a.x) * t, gy = a.y + (b.y - a.y) * t, vh = 2 * CAM * Math.tan(FOV / 2), glow = [0.5 + gx / (vh * aspect), 0.5 + gy / vh];
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.depthMask(false); gl.useProgram(back.p); gl.bindVertexArray(empty); gl.uniform2f(back.u.uRes, W, H); gl.uniform2f(back.u.uGlow, glow[0], glow[1]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.depthMask(true); gl.useProgram(cards.p); gl.bindVertexArray(vao);
    var u = cards.u; gl.uniform1i(u.uData, 0); gl.uniform1i(u.uAtlas, 1); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3f(u.uCam, 0, 0, CAM);
    gl.uniform1i(u.uA, fa); gl.uniform1i(u.uB, fb); gl.uniform1f(u.uT, t); gl.uniform1f(u.uTime, S.time); gl.uniform1f(u.uLit, window.LITV !== undefined ? window.LITV : clamp((p - 2.84) * 17, 0, 5.2)); gl.uniform1f(u.uBurst, S.burst);
    gl.uniform1f(u.uAspect, aspect); gl.uniform1f(u.uPtrOn, S.on); gl.uniform2f(u.uPtr, S.ptr[0], S.ptr[1]);
    gl.uniform4f(u.uPA, a.x, a.y + bob, 0, a.s); gl.uniform4f(u.uPB, b.x, b.y + bob, 0, b.s); gl.uniform4fv(u.uRA, fa === 0 ? [0, 0, 0, 1] : rq(a)); gl.uniform4fv(u.uRB, rq(b));
    gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uGlow, glow[0], glow[1]);
    gl.drawElementsInstanced(gl.TRIANGLES, indices, gl.UNSIGNED_SHORT, 0, N);
  }
  window.__shot = function (o) { for (var k in o) S[k] = o[k]; visible = false; draw(); };
  function step(now) {
    raf = 0; var dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    // drop resolution on slow devices instead of dropping frames
    if (!reduce && ++frames > 30) { slow = slow * 0.93 + dt * 0.07; if (frames % 45 === 0 && slow > 0.026 && dpr > 0.8) { dpr = Math.max(0.75, dpr * 0.8); resize(); } }
    if (!reduce) S.time += dt;
    S.p += (S.target - S.p) * (reduce ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(S.target - S.p) < 0.0004) S.p = S.target;
    if (S.intro < 1) S.intro = Math.min(1, S.intro + dt / (S.target > 0.02 ? 0.4 : 2.3));
    S.burstV += (-S.burst * 60 - S.burstV * 9) * dt; S.burst = Math.max(-0.12, S.burst + S.burstV * dt);
    for (var k = 0; k < 2; k++) { S.ptr[k] += (S.ptrT[k] - S.ptr[k]) * (1 - Math.exp(-dt * 12)); var tt = S.onT ? S.ptrT[k] : 0; S.tilt[k] += (tt * (k ? -1 : 1) - S.tilt[k]) * (1 - Math.exp(-dt * 3)); }
    S.on += (S.onT - S.on) * (1 - Math.exp(-dt * 6));
    draw(); if (!root.classList.contains("gl-ready")) root.classList.add("gl-ready");
    dirty = false; kick();
  }
  function kick() { if (raf || !visible || document.hidden || (reduce && !dirty)) return; raf = requestAnimationFrame(step); }

  // ------------------------------------------------------------- page hooks
  var heroEl = document.getElementById("hero"), story = document.getElementById("story"), outro = document.getElementById("outro");
  function onScroll() {
    var y = scrollY, vh = innerHeight, sr = story.getBoundingClientRect(), or = outro.getBoundingClientRect();
    var track = Math.max(1, story.offsetHeight - vh), v;
    if (reduce) v = or.top < vh ? 6 : 0;
    else if (or.top < vh) { v = 6; if (S.target < 5.9) S.p = 6; }
    else { v = sr.top > 0 ? clamp(1 - sr.top / Math.max(1, heroEl.offsetHeight), 0, 1) : 1 + clamp(-sr.top / track, 0, 1) * 4; if (S.p > 5.4) S.p = v; }
    visible = true; if (reduce && y > heroEl.offsetHeight && or.top > vh) visible = false;
    kick();
  }
  function start() {
    try { build(); setup(); } catch (e) { if (window.console) console.error("[scene]", e); root.classList.add("no-gl"); return; }
    resize(); onScroll();
    addEventListener("resize", function () { resize(); onScroll(); }); addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", function () { last = performance.now(); kick(); });
    if (!reduce) {
      addEventListener("pointermove", function (e) { S.ptrT = [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2]; if (S.ptr[0] > 5) S.ptr = S.ptrT.slice(); S.onT = 1; }, { passive: true });
      ["pointerup", "pointercancel"].forEach(function (n) { addEventListener(n, function (e) { if (e.pointerType !== "mouse") S.onT = 0; }, { passive: true }); });
      document.addEventListener("pointerleave", function () { S.onT = 0; });
      [heroEl, outro].forEach(function (s) { s.addEventListener("click", function (e) { if (!e.target.closest("a,button")) S.burstV = 5.2; }); });
    }
    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); visible = false; root.classList.add("no-gl"); });
    kick();
  }
  window.__scene = { state: S, kick: function () { dirty = true; kick(); } };
  start();
})();
