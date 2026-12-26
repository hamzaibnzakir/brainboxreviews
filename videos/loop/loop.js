/* Words around an endless 3D loop. Everything sits on the beat: a beat is 12 frames, .4 s. */
var B = .4, NAME = new URLSearchParams(location.search).get("n"), SP = SPECS[NAME], DUR = SP.len * B, LK = '<svg viewBox="0 0 64 64"><use href="#mark"/></svg>', TICK = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="#19b45f"/><path d="M11 20.5l6.4 6.4L29.5 14" fill="none" stroke="#fff" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/></svg>', NOPE = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="#ff4a2e"/><path d="M13 13l14 14M27 13L13 27" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/></svg>';
/* scene: number of frames, ink on it, accent, place for the big words, light on top */
var SC = {
  press: { n: 96, ink: "#1a0f3d", acc: "#6d43ff", y: 172, H: 560, dy: 165, glow: 0 }, marble: { n: 96, ink: "#fff", acc: "#ffc23c", y: 190, glow: .55, fy: 1010, fH: 470, pap: "#1a0f3d" }, tunnel: { n: 96, ink: "#fff", acc: "#ffc23c", y: 560, glow: .5, fy: 560, fH: 760, dim: .5 },
  steps: { n: 96, ink: "#fff", acc: "#ffe14d", y: 176, H: 430, dy: 90, glow: .08 }, parcel: { n: 96, ink: "#fff", acc: "#ffc23c", y: 176, H: 440, dy: 70, glow: .15 }, locks: { n: 192, ink: "#1a0f3d", acc: "#5a22f0", y: 172, H: 400, dy: 130, glow: 0 }
};
var segs = SP.sc.map((s, i) => ({ s: s[0], a: s[1], b: i + 1 < SP.sc.length ? SP.sc[i + 1][1] : SP.len, o: s[2] || {} })), segAt = q => segs.find(s => q >= s.a && q < s.b) || segs[segs.length - 1];
var X1 = document.getElementById("bg").getContext("2d"), X2 = document.getElementById("fg").getContext("2d"), IC = {}, PUN = [];
function im(u) { if (!IC[u]) { var k = Object.keys(IC); if (k.length > 40) delete IC[k[0]]; IC[u] = new Promise((r, j) => { var i = new Image(); i.onload = () => i.decode().then(() => r(i), () => r(i)); i.onerror = () => r(null); i.src = u; }); } return IC[u]; }
var pad = (v, n) => String(v).padStart(n, "0");
async function plate(t) {
  var g = segAt(t / B + 1e-6), d = SC[g.s], f = Math.round((t - g.a * B) * 30 + (g.o.off || 0)) % d.n; f = (f + d.n) % d.n; if (d.lo) f = f;
  var P = await Promise.all([im("L/" + g.s + "/f_" + pad(f, 4) + ".jpg"), im("L/" + g.s + "_m/m_" + pad(f, 4) + ".png")]), a = P[0], m = P[1]; if (!a) { console.error("no frame", g.s, f); return; }
  var z = 1, cx = 540, cy = 1000; PUN.forEach(p => { var u = t - p[0]; if (u >= 0) z *= 1 + p[1] * Math.exp(-u * p[2]); });
  z *= g.o.z || 1; var dy = g.o.dy === undefined ? d.dy || 0 : g.o.dy, dr = (X, i) => { X.drawImage(i, cx - cx * z, cy - cy * z + dy, 1080 * z, 1920 * z); };
  X1.globalCompositeOperation = "source-over"; X1.imageSmoothingQuality = "high"; X1.filter = g.o.bg || "none"; dr(X1, a); X1.filter = "none"; var y0 = cy - cy * z + dy; if (y0 > 0) { X1.filter = g.o.bg || "none"; X1.drawImage(a, 0, 0, a.width, 2, cx - cx * z, -2, 1080 * z, y0 + 3); X1.filter = "none"; }
  X2.globalCompositeOperation = "source-over"; X2.clearRect(0, 0, 1080, 1920); if (m) { X2.filter = "none"; dr(X2, m); X2.globalCompositeOperation = "source-in"; dr(X2, a); }
  if (d.glow) { [[X1, "screen"], [X2, "source-atop"]].forEach((q, i) => { if (i) return; q[0].globalCompositeOperation = q[1]; q[0].filter = "blur(34px) brightness(.9) contrast(1.35)"; q[0].globalAlpha = d.glow; dr(q[0], a); q[0].globalAlpha = 1; q[0].filter = "none"; }); }
  X2.globalCompositeOperation = "source-over"; if (d.dim) { var on = SP.t.some(x => x[2] === "front" && t >= x[0] * B - .05 && t < x[1] * B) ? 1 : 0; if (on) { var G = X2.createRadialGradient(540, 940, 120, 540, 940, 1050); G.addColorStop(0, "rgba(14,5,52,.74)"); G.addColorStop(1, "rgba(14,5,52,.12)"); X2.fillStyle = G; X2.fillRect(0, 0, 1080, 1920); } }
}
function punch(b, k, d) { PUN.push([b * B, k, d || 7]); }
/* a block of big words: every line is stretched to the full width */
var AN = ["rise", "flip", "pop", "slam", "drop"], bi = 0;
function block(b0, b1, mode, text, o) {
  o = o || {}; var g = segAt(b0), d = SC[g.s], e = h('<div class="b ' + mode + " " + (o.c || "") + '"></div>'), W = mode === "back" ? 980 : 900, k = 0, LS = [], ani = o.an || AN[bi++ % 5], st = o.st || 1, H = 0; e.style.setProperty("--ink", o.ink || g.o.ink || d.ink); e.style.setProperty("--acc", o.acc || g.o.acc || d.acc); if (o.pap || d.pap) e.style.setProperty("--pap", o.pap || d.pap); e.style.fontStretch = (o.fs || 80) + "%"; show(e, b0 * B - .08, b1 * B + (o.keep ? 9 : .02));
  text = text.replace(/\*([^*|]+)\*/g, (m, q) => q.split(" ").map(w => "*" + w + "*").join(" "));
  text.split("|").forEach((ln, li) => {
    var L = h('<div class="l"></div>', e); ln.trim().split(" ").forEach((w, wi) => {
      var ac = /^\*.*\*$/.test(w), tx = ac ? w.slice(1, -1) : w, s = h('<span class="w ' + (ac ? "a " : "") + (ani === "rise" ? "clip" : "") + '"></span>', L), t = (b0 + (o.at ? o.at[k] !== undefined ? o.at[k] : o.at[o.at.length - 1] + k - o.at.length + 1 : k * st)) * B - .05, plate = /plate/.test(o.c || ""); if (wi < ln.trim().split(" ").length - 1) L.insertBefore(document.createTextNode(" "), null); k++;
      var nm = tx.match(/^\{(.*)\}(.*)$/); if (nm) { var q = nm[1].split(">"), tail = nm[2].replace(/\*/g, ""); s.classList.add("num"); s.textContent = q[1]; s._n = [+q[0].replace(/\D/g, ""), +q[1].replace(/\D/g, ""), q[1].replace(/[\d,]+.*/, ""), t, (+q[2] || 4) * B]; live(s, function (T) { var u = Math.max(0, Math.min(1, (T - s._n[3]) / s._n[4])); u = 1 - Math.pow(1 - u, 2.2); s.textContent = s._n[2] + Math.round(s._n[0] + (s._n[1] - s._n[0]) * u).toLocaleString("en-US") + s._tl; }); s._tl = tail; s.textContent = q[1] + tail; to(s, t, .3, { s: [.3, 1], o: [0, 1] }, "back"); sfx(t, "pop", .5); for (var z = 0; z < s._n[4]; z += .07) sfx(t + z, "tick", .22); return; }
      var C = plate ? [s] : [...tx].map(c => h('<span class="c">' + (c === "&" ? "&amp;" : c) + "</span>", s)), n = C.length; if (plate) s.textContent = tx; if (plate || ani === "slam") C = [s];
      C.forEach((c, i) => { var dt = t + i * .022, r = (i % 2 ? 1 : -1);
        if (ani === "slam" || plate) to(c, t, .2, { s: [2.7, 1], o: [0, 1], blur: [14, 0], rz: [r * 4, plate ? (wi + li) % 2 ? 1.2 : -1.4 : 0] }, "out5"); else if (ani === "rise") to(c, dt, .34, { y: [230, 0], rz: [9, 0] }, "back"); else if (ani === "flip") { c._p = 1; to(c, dt, .36, { rx: [-100, 0], y: [40, 0], o: [0, 1] }, "back"); } else if (ani === "drop") to(c, dt, .4, { y: [-520, 0], rz: [r * 30, 0], o: [0, 1] }, "back"); else to(c, dt, .34, { s: [0, 1], rz: [r * 46, 0] }, "back2"); });
      sfx(t + .02, ani === "slam" || plate ? "hit" : ani === "drop" ? "stamp" : "whoosh", ani === "slam" || plate ? .55 : .3); if (ani === "slam" || plate) { shake(t + .1, 13, .3); }
      if (o.keep) return; var x = b1 * B - .17, mo = o.out || ["up", "fall", "zoom"][(bi + li) % 3]; if (plate) mo = "zoom"; C.forEach((c, i) => { var r = i % 2 ? 1 : -1; if (mo === "up" && ani !== "slam") to(c, x + i * .008, .15, { y: [0, -240], o: [1, 0] }, "in"); else if (mo === "fall") to(c, x + i * .008, .16, { y: [0, 420], rz: [0, r * 40], o: [1, 0] }, "in"); else to(c, x, .16, { s: [1, 1.7], o: [1, 0], blur: [0, 12] }, "in"); });
    });
    LS.push(L); L._w = L.offsetWidth;
  });
  var top = o.max || 430, cap = o.H || (mode === "back" ? d.H || 620 : d.fH || 480), FS; for (;;) { FS = LS.map(L => Math.min(top, 100 * W / L._w)); H = FS.reduce((q, f) => q + f * .84, 0); if (H <= cap || top < 60) break; top *= .96; }
  LS.forEach((L, i) => { L.style.fontSize = FS[i] + "px"; L.style.marginTop = i ? FS[i] * .04 + "px" : 0; if (o.al === "c") { L.style.marginLeft = L.style.marginRight = "auto"; } });
  e.style.top = (o.y || (mode === "back" ? d.y : d.fy || 1010)) + "px"; e.dataset.h = H; to(e, b0 * B, (b1 - b0) * B, { s: [1, 1.045] }, "lin"); return e;
}
function list(b0, b1, items, o) { o = o || {}; items.forEach((x, i) => { var no = x[0] === "-", e = h('<div class="li" style="top:' + ((o.y || 1000) + i * 142) + 'px">' + (no ? NOPE : TICK) + "<span>" + x.replace(/^-/, "") + "</span></div>"), t = (b0 + i * (o.st || 1)) * B - .04; show(e, t, b1 * B); to(e, t, .32, { x: [-900, 0], rz: [-9, 0] }, "back"); to(e, b1 * B - .16 + i * .015, .15, { x: [0, 1100] }, "in"); sfx(t + .04, no ? "stamp" : "star", no ? .5 : .55, i); }); }
function end(b0, o) {
  o = o || {}; var t = b0 * B, p = h('<div class="pan"></div>'), e = h('<div class="end"><div class="mk">' + LK + "</div><h1>BrainBox<br>Reviews</h1><div class=\"pill\">" + (o.pill || "Free plan on the Shopify App Store") + "</div><p>" + (o.p || "Brand new. We read every comment.") + "</p></div>"); show(p, t - .1, 99); show(e, t - .1, 99);
  to(p, t - .08, .42, { s: [.2, 1], y: [900, 0], rz: [-16, 0] }, "back"); var m = e.querySelector(".mk"), a = e.querySelector("h1"), c = e.querySelector(".pill"), q = e.querySelector("p"); to(m, t + B - .06, .5, { s: [0, 1], rz: [-200, 0] }, "back"); to(a, t + 1.6 * B, .34, { y: [120, 0], o: [0, 1] }, "back"); to(c, t + 2.6 * B, .34, { s: [0, 1] }, "back2"); to(q, t + 3.4 * B, .3, { y: [50, 0], o: [0, 1] }, "out");
  sfx(t, "whoosh", .8); sfx(t + .1, "hit", .7); sfx(t + B, "coin", .7); sfx(t + 2.6 * B, "pop", .8); sfx(t + 3 * B, "shimmer", .4); var x = SP.len * B; to(p, x - .2, .2, { y: [0, 1700], rz: [0, 12] }, "in"); to(e, x - .2, .2, { y: [0, 1700], rz: [0, 12] }, "in");
}
/* sounds of the scene itself */
var AMB = { press: q => q % 2 === 0 ? [["stamp", .8], ["star", .35, (q / 2) % 6]] : [], marble: q => [["tap", .16]], steps: q => [["star", .5, [0, 2, 3, 4, 5, 4, 3, 1][q % 8]]], locks: q => q % 2 === 0 ? [["tick", .7], ["coin", .4]] : [], parcel: q => q % 2 === 0 ? [["pop", .6], ["coin", .22]] : [["tick", .3]], tunnel: q => [["whoosh", .3, .35, 400, 5000]] };
var AUDIO, cues = window.cues || [];
document.fonts.load("800 100px Bri").then(() => document.fonts.load("700 50px Ins")).then(() => document.fonts.load("500 20px Ins")).then(() => {
  window.Z0 = 1; SP.t.forEach(x => { if (x[2] === "list") list(x[0], x[1], x[3], x[4]); else if (x[2] === "end") end(x[0], x[3]); else block(x[0], x[1], x[2], x[3], x[4]); });
  (SP.fine || []).forEach(f => { var g = segAt(f[0]), e = h('<div class="fine" style="--ink:' + (f[3] || g.o.ink || SC[g.s].ink) + '">' + f[2] + "</div>"); show(e, f[0] * B, f[1] * B); });
  segs.forEach((g, i) => { var w = h('<div class="wm" style="--ink:' + (g.o.ink || SC[g.s].ink) + '">' + ((g.o.ink || SC[g.s].ink) === "#fff" ? LK.replace("#mark", "#markw") : LK) + "BrainBox Reviews</div>"); show(w, g.a * B, Math.min(g.b, SP.end || 99) * B); for (var q = g.a; q < g.b; q++) AMB[g.s](q - g.a).forEach(c => sfx(q * B, c[0], c[1] * (g.o.amb || 1), ...c.slice(2))); if (i) { flash(g.a * B, .16, "#fff"); punch(g.a, .55, 9); sfx(g.a * B, "whoosh", .8); sfx(g.a * B, "hit", .6); } });
  (SP.pun || []).forEach(p => punch(p, .16)); AUDIO = { music: SP.mu }; var fr = window.frame; window.draw = async t => { fr(t); await plate(t); return 1; }; window.READY = 1;
});
