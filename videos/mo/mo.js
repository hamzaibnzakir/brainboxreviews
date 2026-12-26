/* Motion design kit: everything is an exact function of time, on a 150 BPM grid (b = .4 s). */
var b = .4, FX = [], lerp = (a, c, u) => a + (c - a) * u, cl = u => Math.max(0, Math.min(1, u)), sm = u => { u = cl(u); return u * u * (3 - 2 * u); }, o5 = u => 1 - Math.pow(1 - cl(u), 5), io5 = u => { u = cl(u); return u < .5 ? 16 * u * u * u * u * u : 1 - Math.pow(-2 * u + 2, 5) / 2; }, spr = (u, f, d) => u <= 0 ? 0 : 1 - Math.exp(-u * (d || 9)) * Math.cos(u * (f || 14));
/* effects for the finishing step: bend (lens), ca (colour split), bloom, squeeze (picture closes like an old screen) */
function fx(k, t, d, a, c, z) { FX.push({ k: k, t: t, d: d, a: a, c: c, z: z || "out" }); }
window.POST = t => { var o = { bend: 0, ca: 0, bloom: 0, squeeze: 0, zoom: 0 }; FX.forEach(f => { if (t >= f.t && t < f.t + f.d) o[f.k] += lerp(f.a, f.c, Z[f.z]((t - f.t) / f.d)); }); return o; };
/* words made of letters. m: how they come in */
function word(tx, t0, t1, o) {
  o = o || {}; var e = h('<div class="wd ' + (o.c || "") + '" style="top:' + (o.y || 860) + "px;font-size:" + (o.f || 170) + "px;" + (o.css || "") + '"></div>', o.in); show(e, t0 - .02, t1 + .02); var L = [...tx].map(c => h("<i>" + (c === "&" ? "&amp;" : c) + "</i>", e)), m = o.m || "blur", s = o.s === undefined ? .022 : o.s;
  L.forEach((l, i) => { var t = t0 + i * s, r = i % 2 ? 1 : -1;
    if (m === "blur") to(l, t0, .16, { o: [0, 1], blur: [16, 0] }, "out"); else if (m === "rise") to(l, t, .34, { y: [o.f * .7 || 120, 0], rz: [14, 0], o: [0, 1], blur: [10, 0] }, "back"); else if (m === "curve") to(l, t, .42, { y: [(i - L.length / 2) * (i - L.length / 2) * 9 + 60, 0], x: [(i - L.length / 2) * -26, 0], rz: [(i - L.length / 2) * -12, 0], o: [0, 1], blur: [12, 0] }, "out5"); else if (m === "side") to(l, t, .3, { x: [130, 0], sx: [1.7, 1], o: [0, 1], blur: [14, 0] }, "out5"); else if (m === "z") { l._p = 1; to(l, t, .36, { z: [900, 0], o: [0, 1], blur: [18, 0] }, "out5"); } });
  if (o.drift) to(e, t0, t1 - t0, { s: o.drift }, "lin"); var x = o.x === undefined ? .14 : o.x, q = o.out;
  if (q === "blur") L.forEach((l, i) => to(l, t1 - x + i * .004, x, { o: [1, 0], blur: [0, 18], x: [0, (i - L.length / 2) * 16] }, "in")); else if (q === "suck") L.forEach((l, i) => to(l, t1 - x, x, { x: [0, (L.length / 2 - i) * o.f * .5], s: [1, .1], o: [1, 0], blur: [0, 8] }, "in")); else if (q === "up") L.forEach((l, i) => to(l, t1 - x - .06 + i * .006, x, { y: [0, -o.f], o: [1, 0], blur: [0, 12] }, "in")); e.L = L; return e;
}
function bg(c, t0, t1, css) { var e = h('<div class="full" style="background:' + c + ";" + (css || "") + '"></div>'); show(e, t0, t1); return e; }
var STARP = "M50 6 61.8 36.2 94 38.2 69 58.8 77.2 90 50 72.6 22.8 90 31 58.8 6 38.2 38.2 36.2Z";
window.draw = async (t, c) => { window.TC = c; window.frame(t); if (window.plates) await window.plates(t); return JSON.stringify(window.POST(t)); };
