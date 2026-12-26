/* A small timeline: to(element, start, length, {what: [from, to]}, easing). frame(t) draws one exact moment. */
var St = document.getElementById("st"), EL = [], cues = [], SHK = [], FL = [], GLF = null, GLW = [];
var Z = { lin: t => t, sh: t => .55 * (1 - Math.pow(1 - t, 3)) + .45 * t, out: t => 1 - Math.pow(1 - t, 3), out5: t => 1 - Math.pow(1 - t, 5), in: t => t * t * t, grav: t => .3 * t + .7 * t * t * t, io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  back: t => 1 + 2.9 * Math.pow(t - 1, 3) + 1.9 * Math.pow(t - 1, 2), back2: t => 1 + 4.6 * Math.pow(t - 1, 3) + 3.6 * Math.pow(t - 1, 2), el: t => t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -9 * t) * Math.sin((t * 8 - .75) * 2.094) + 1 };
var rs = 11; function rnd() { rs = (rs * 16807) % 2147483647; return (rs - 1) / 2147483646; } function rr(a, b) { return a + (b - a) * rnd(); }
function h(html, parent) { var d = document.createElement("div"); d.innerHTML = html.trim(); var e = d.firstElementChild; (parent || St).appendChild(e); return e; }
function reg(e) { if (!e._k) { e._k = {}; e._w = null; e._d = e.style.display; EL.push(e); } return e; }
function to(e, t, d, p, ease) { reg(e); for (var k in p) { var v = p[k]; (e._k[k] = e._k[k] || []).push({ t: t, d: Math.max(d, .0001), a: Array.isArray(v) ? v[0] : null, b: Array.isArray(v) ? v[1] : v, z: Z[ease || "out"] }); } return e; }
function show(e, a, b) { reg(e)._w = [a, b]; return e; }
function live(e, f) { reg(e)._f = f; return e; }
function val(K, t) { var v = null; for (var i = 0; i < K.length; i++) { var g = K[i]; if (t < g.t) { if (v === null) v = g.a !== null ? g.a : g.b; break; } var a = g.a !== null ? g.a : v === null ? 0 : v; v = a + (g.b - a) * g.z(Math.min(1, (t - g.t) / g.d)); } return v; }
var defs = document.getElementById("defs");
function paint(e, t) {
  if (e._w) { var on = t >= e._w[0] && t < e._w[1]; e.style.display = on ? e._d || "" : "none"; if (!on) return; }
  var k = e._k, g = n => k[n] ? val(k[n], t) : null, T = "", f = "", v;
  var x = g("x"), y = g("y"), z = g("z"); if (e._p) T = "perspective(1500px)"; if (x !== null || y !== null || z !== null) T += "translate3d(" + (x || 0) + "px," + (y || 0) + "px," + (z || 0) + "px)";
  if ((v = g("rx")) !== null) T += "rotateX(" + v + "deg)"; if ((v = g("ry")) !== null) T += "rotateY(" + v + "deg)"; if ((v = g("rz")) !== null) T += "rotate(" + v + "deg)";
  if ((v = g("s")) !== null) T += "scale(" + Math.max(v, .0001) + ")"; var sx = g("sx"), sy = g("sy"); if (sx !== null || sy !== null) T += "scale(" + (sx === null ? 1 : sx) + "," + (sy === null ? 1 : sy) + ")";
  if (T) e.style.transform = T; if ((v = g("o")) !== null) e.style.opacity = Math.max(0, Math.min(1, v));
  var bx = g("bx") || 0, by = g("by") || 0;
  if (k.bx || k.by) { if (bx > .5 || by > .5) { if (!e._id) { e._id = "f" + EL.indexOf(e); defs.insertAdjacentHTML("beforeend", '<filter id="' + e._id + '" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0 0"/></filter>'); } defs.querySelector("#" + e._id).firstElementChild.setAttribute("stdDeviation", bx + " " + by); f += "url(#" + e._id + ") "; } }
  if ((v = g("blur")) !== null && v > .3) f += "blur(" + v + "px) "; if ((v = g("br")) !== null) f += "brightness(" + v + ") "; if (k.blur || k.br || k.bx || k.by) e.style.filter = f || "none";
  if ((v = g("circ")) !== null) e.style.clipPath = "circle(" + Math.max(0, v) + "px at " + (e._c || "50% 50%") + ")";
  if ((v = g("starc")) !== null) e.style.clipPath = starClip(v, g("starr") || 0, e._cx || 540, e._cy || 900);
  if (e._f) e._f(t, e);
}
function starPts(r, rot, cx, cy, q) { var P = []; for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5 + rot, R = i % 2 ? r * (q || .5) : r; P.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); } return P; }
function starClip(r, rot, cx, cy) { return "polygon(" + starPts(Math.max(0, r), rot, cx, cy).map(p => p[0].toFixed(1) + "px " + p[1].toFixed(1) + "px").join(",") + ")"; }
function sfx(t, n, g) { cues.push([+t.toFixed(3), n, g === undefined ? 1 : g].concat([].slice.call(arguments, 3))); }
function shake(t, a, d) { SHK.push([t, a, d || .5]); }
function flash(t, d, c) { var e = h('<i class="full" style="background:' + (c || "#fff") + ';z-index:90"></i>'); show(e, t, t + d); to(e, t, d, { o: [1, 0] }, "out"); }
/* time of word i in spoken line n */
function wt(n, i) { var L = LINES[n], w = L.text.split(" "), tot = 0, at = 0; w.forEach((q, j) => { var c = q.length + 1.6; if (j < i) at += c; tot += c; }); return VO + L.start + (L.end - L.start) * at / tot; }
function ls(n) { return VO + LINES[n].start; } function le(n) { return VO + LINES[n].end; }
/* words that pop in when they're spoken. parts: [text, time, class] ("/" = new line) */
function say(parts, end, o) {
  o = o || {}; var e = h('<div class="say ' + (o.c || "") + '" style="top:' + (o.y || 200) + 'px;font-size:' + (o.f || 140) + 'px;' + (o.css || "") + '"></div>', o.in); show(e, parts[0][1] - .1, end);
  parts.forEach(function (p, i) { if (p[0] === "/") { e.appendChild(document.createElement("br")); return; } var s = h('<span class="' + (p[2] || "") + '">' + p[0] + "</span>", e); e.appendChild(document.createTextNode(" ")); var m = o.m || "pop", t = p[1] - .07;
    if (m === "slam") to(s, t, .2, { s: [2.6, 1], o: [0, 1], blur: [16, 0] }, "out5"); else if (m === "drop") to(s, t, .34, { y: [-190, 0], o: [0, 1], rz: [rr(-14, 14), 0] }, "back"); else to(s, t, .26, { y: [84, 0], s: [.72, 1], o: [0, 1], rz: [rr(-5, 5), 0] }, "back"); });
  if (!o.cut) to(e, end - .13, .13, { y: [0, -46], o: [1, 0] }, "in"); return e;
}
/* breaks an element of w x h into triangles that fly from the hit point */
function shatter(html, box, t, hit, o) {
  o = o || {}; var W = box[2], H = box[3], nx = o.nx || 4, ny = o.ny || 5, P = [], wrap = h('<div class="abs" style="z-index:25;left:' + box[0] + "px;top:" + box[1] + "px;width:" + W + "px;height:" + H + 'px"></div>', o.in); show(wrap, t, t + (o.d || 1.3));
  for (var j = 0; j <= ny; j++) { P[j] = []; for (var i = 0; i <= nx; i++) P[j][i] = [W * (i + (i && i < nx ? rr(-.36, .36) : 0)) / nx, H * (j + (j && j < ny ? rr(-.36, .36) : 0)) / ny]; }
  for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { var a = P[j][i], b = P[j][i + 1], c = P[j + 1][i + 1], d = P[j + 1][i]; (rnd() > .5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]).forEach(function (q) {
    var cx = (q[0][0] + q[1][0] + q[2][0]) / 3, cy = (q[0][1] + q[1][1] + q[2][1]) / 3, e = h('<div class="abs" style="inset:0;transform-origin:' + cx + "px " + cy + "px;clip-path:polygon(" + q.map(p => p[0].toFixed(1) + "px " + p[1].toFixed(1) + "px").join(",") + ')">' + html + "</div>", wrap);
    e._p = 1; var dx = cx - hit[0], dy = cy - hit[1], l = Math.hypot(dx, dy) + 60, pw = 780 * Math.pow(300 / (l + 150), .4) * rr(.7, 1.35), D = rr(1.1, 1.45);
    to(e, t, D, { x: [0, dx / l * pw], z: [0, rr(60, 760)], rx: [0, rr(-210, 210)], ry: [0, rr(-210, 210)], rz: [0, rr(-130, 130)] }, "sh"); to(e, t, D * 1.05, { y: [0, dy / l * pw * .9 + 900] }, "grav"); to(e, t + .8, .4, { o: [1, 0] }, "in"); }); }
}
function img(src, w, css, p) { return h('<img class="abs" src="' + src + '" style="width:' + w + "px;" + (css || "") + '">', p); }
/* the made-up dull form */
function form(w) { var r = (a, b) => '<div class="fr"><b>' + a + "</b><i>" + (b || "") + "</i></div>"; return '<div class="form" style="zoom:' + w / 860 + '"><small>FORM RV-27</small><h3>CUSTOMER REVIEW<br>DECLARATION</h3>' + r("1a. Name of customer", "J. Smith") + r("1b. Rating (1 to 5)", "5") + r("2. Describe the product", "Good.") + r("3. Would you buy again", "Yes") + '<div class="ck"><u></u>Photo attached <u></u>Verified <u class="x"></u>Other</div>' + r("4. Total stars, line 1b", "5") + '<p>Attach form RV-27B if the customer has more than one opinion. Do not write below this line.</p></div>'; }
var GSTAR = (function () { var P = starPts(100, 0, 110, 110, .47), o = ""; for (var i = 0; i < 10; i++) { var a = P[i], b = P[(i + 1) % 10], sh = ["#ffd766", "#f09a12", "#ffc33a", "#d97f06", "#ffb52e", "#c86f02", "#ffcf57", "#e58c0a", "#ffe08a", "#f3a21c"][i]; o += '<path d="M110 110L' + a + "L" + b + 'Z" fill="' + sh + '"/>'; } return '<svg viewBox="0 0 220 220" style="width:100%;height:100%;display:block;filter:drop-shadow(0 26px 30px #0007)">' + o + "</svg>"; })();
var LOGO = '<svg viewBox="0 0 48 48" class="lg"><use href="#mark"/></svg>';
function brand() { var e = h('<div class="wm">' + LOGO + "BrainBox Reviews</div>"); live(e, function (t) { var D = window.DARKT && DARKT.some(q => t >= q[0] && t < q[1]); e.style.color = D ? "#1a0f3d" : "#fff"; }); return e; }
/* closing card: the name being typed into a search field */
function endcard(t, o) {
  o = o || {}; var e = h('<div class="full" style="background:#ffc23c;z-index:40"></div>'); show(e, t - .4, 999); e._cx = 540; e._cy = 860; to(e, t - .4, .62, { starc: [0, 2600], starr: [-1.2, 0] }, "in"); sfx(t - .15, "whoosh", .9, .6, 200, 6000);
  var s = h('<div class="abs" style="left:290px;top:' + 330 + 'px;width:500px;height:500px">' + GSTAR + "</div>", e); to(s, t + .1, .8, { s: [0, 1], rz: [-140, 0] }, "back"); live(s, null); to(s, t + .95, 4, { rz: [0, 14], y: [0, -14] }, "lin"); sfx(t + .22, "coin", .8);
  var b = h('<div class="abs srch"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="#1a0f3d" stroke-width="2.6"/><path d="M15.5 15.5L21 21" stroke="#1a0f3d" stroke-width="2.8" stroke-linecap="round"/></svg><span></span></div>', e); to(b, t + .12, .45, { y: [420, 0], s: [.8, 1] }, "back");
  var N = "BrainBox Reviews", at = t + (o.type || .45), sp = b.querySelector("span"); live(b, function (q) { var n = Math.max(0, Math.min(N.length, Math.floor((q - at) / .055))); sp.innerHTML = N.slice(0, n) + (Math.floor(q * 2.4) % 2 || n < N.length ? '<i class="car"></i>' : ""); }); for (var i = 0; i < N.length; i++) sfx(at + i * .055, "key", .34);
  var c = h('<div class="abs res"><img src="../../landing/logo.png"><div><b>BrainBox Reviews</b><small>Shopify App Store</small></div><em>Install</em></div>', e), ct = at + N.length * .055 + .08; to(c, ct, .4, { y: [160, 0], o: [0, 1], s: [.9, 1] }, "back"); sfx(ct + .03, "pop", .8);
  var f = h('<div class="abs foot">' + (o.foot || "Free plan. Or all of Pro, <b>free for 14 days</b>.") + "</div>", e); to(f, ct + .22, .4, { y: [70, 0], o: [0, 1] }, "back"); sfx(ct + .5, "shimmer", .5); return e;
}
window.frame = function (t) {
  var sx = 0, sy = 0, sr = 0; SHK.forEach(function (k) { var d = t - k[0]; if (d >= 0 && d < k[2]) { var a = k[1] * Math.pow(1 - d / k[2], 2); sx += a * Math.sin(d * 97 + 1); sy += a * Math.sin(d * 83 + 2.4); sr += a * .02 * Math.sin(d * 71); } });
  St.style.transform = "translate(" + sx.toFixed(2) + "px," + sy.toFixed(2) + "px) rotate(" + sr.toFixed(3) + "deg) scale(" + (sx || sy ? 1.035 : 1) + ")";
  for (var i = 0; i < EL.length; i++) paint(EL[i], t);
  var g = GLW.some(w => t >= w[0] && t < w[1]), c = document.getElementById("scene"); if (!c) return; c.style.visibility = g ? "visible" : "hidden"; if (g && window.__shot) { window.GT = t; window.__shot(GLF(t)); }
};
