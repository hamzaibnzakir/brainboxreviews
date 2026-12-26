/* Your reviews look like a tax form. */
VO = .12; var HIT = wt(1, 2) + .1, G0 = ls(6) - .1, END = ls(9) + .05; window.DUR = le(9) + 1.15;
window.DARKT = [[0, HIT], [ls(3) - .1, wt(4, 2)], [wt(4, 2), ls(5) - .1], [END, 99]];
// 1. the form
var A = h('<div class="full" style="background:radial-gradient(circle at 50% 40%,#dcdbd4,#a9a79f)"></div>'); show(A, 0, HIT);
var fbox = [130, 590, 820, 1125], FH = form(820), F = h('<div class="abs p3" style="left:130px;top:590px">' + FH + "</div>", A); F.style.left = "190px"; F.style.top = "650px"; to(F, -.4, HIT + .5, { ry: [-26, -7], rx: [16, 5], rz: [-7, -2.5], s: [.86, 1.03] }, "out");
var ST = h('<div class="abs stamp" style="left:250px;top:1120px">BORING</div>', A), ts = wt(0, 6) - .05; show(ST, ts, HIT); to(ST, ts, .15, { s: [2.4, 1], rz: [-24, -13], o: [0, 1] }, "in"); sfx(ts + .14, "stamp", 1); shake(ts + .14, 22, .35);
say([["Your", -.2], ["product", -.2], ["reviews", -.2], ["/", 0], ["look", -.2], ["like", wt(0, 4) - .1], ["/", 0], ["a", wt(0, 5)], ["tax", wt(0, 6), "co"], ["form.", wt(0, 7), "co"]], ls(1) - .02, { c: "dk", f: 111, y: 200 });
say([["So", wt(1, 0)], ["we", wt(1, 1)]], HIT, { c: "dk", f: 230, y: 230, cut: 1 });
for (var i = 0; i < 3; i++) sfx(.05 + i * .5, "tick", .35);
// the star comes in
var SR = h('<div class="abs" style="left:240px;top:850px;width:600px;height:600px;z-index:30">' + GSTAR + "</div>", A); show(SR, HIT - .42, HIT); to(SR, HIT - .42, .42, { x: [900, 0], y: [1100, 0], s: [.5, 1.05], rz: [-420, 20], bx: [40, 12] }, "in"); sfx(HIT - .02, "riser", .75, 1.25); sfx(HIT - .12, "whoosh", 1, .4, 300, 7000);
sfx(HIT, "hit", 1.15); sfx(HIT, "glass", .8); sfx(HIT + .02, "sub", .8); shake(HIT, 60, .8); flash(HIT, .22);
window.CRASH = 1;
// 2. liquid glass
var B = h('<div class="full" style="background:radial-gradient(circle at 50% 46%,#4634b8,#1a0f3d 62%,#0d0722)"></div>'); show(B, HIT, ls(3) + .5);
var bs = h('<div class="abs" style="left:300px;top:760px;width:600px;height:600px">' + GSTAR + "</div>", B); show(bs, HIT, HIT + .5); to(bs, HIT, .5, { s: [1.05, 5.4], rz: [20, 80], o: [1, 0] }, "in");
say([["smashed", HIT + .06, "g"], ["/", 0], ["it.", HIT + .2, "g"]], ls(2) + .02, { f: 262, y: 210, m: "slam" });
shatter(FH, [230, 650, 820, 1125], HIT, [340, 560], { in: B, nx: 5, ny: 7, d: 1.5 });
function look(p, src, w, H, t, css) { return h('<div class="abs card p3" style="left:' + (600 - w / 2) + "px;top:" + (t || 660) + "px;width:" + w + "px;height:" + H + "px;" + (css || "") + '"><img src="' + src + '" style="width:100%;display:block"></div>', p); }
var g = look(B, "../shots2/glassd.png", 850, 1180, 610); var tg = ls(2) - .05; show(g, tg, 99); to(g, tg, .7, { y: [1500, 0], rx: [58, 6], ry: [-34, -15], rz: [12, 3], s: [.7, 1] }, "out5"); to(g, tg + .7, 1.7, { ry: [-15, 13], rx: [6, -3], s: [1, 1.07] }, "io"); sfx(tg + .1, "whoosh", .7); sfx(wt(2, 4), "tap", .8); sfx(wt(2, 5) + .05, "tap", .6);
var shine = h('<i class="abs" style="left:-30%;top:-10%;width:34%;height:130%;background:linear-gradient(90deg,#fff0,#ffffff88,#fff0);transform:rotate(18deg);mix-blend-mode:screen"></i>', g); to(shine, wt(2, 4) - .1, .75, { x: [-200, 1500], rz: [18, 18] }, "io");
say([["liquid", wt(2, 4)], ["glass.", wt(2, 5), "g"]], ls(3) + .5, { f: 176, y: 235, in: B, css: "left:132px", cut: 1 });
[[190, 90], [930, 60], [1010, 130], [120, 46]].forEach(function (q, i) { var e = h('<i class="abs" style="left:' + q[0] + "px;top:" + (560 + i * 340) + "px;width:" + q[1] * 2 + "px;height:" + q[1] * 2 + 'px;border-radius:50%;background:radial-gradient(circle at 34% 28%,#fff,#ffffff22 22%,#ffb52e44 60%,#ffffff66 96%);box-shadow:inset 0 0 22px #fff8,0 30px 50px -10px #0008"></i>', B); show(e, tg, 99); to(e, tg + .1 + i * .06, .5, { s: [0, 1] }, "back"); to(e, tg, 2.4, { y: [260, -190 - i * 40] }, "lin"); });
// 3. paper: the glass scene tears in two
var tp = ls(3) - .06, jag = []; for (i = 0; i <= 26; i++) jag.push([48 + (i % 2 ? 1 : -1) * rr(.8, 3.4) + Math.sin(i * .7) * 3, i / 26 * 100]);
var C = h('<div class="full" style="background:#efe3cd"></div>'); show(C, tp, wt(4, 2)); St.insertBefore(C, B);
var L2 = B.cloneNode(true), kids = [B, L2]; St.insertBefore(L2, B.nextSibling);
(function twin(a, b) { if (a._k || a._w) { reg(b); b._k = a._k || {}; b._w = a._w; } for (var i = 0; i < a.children.length; i++) twin(a.children[i], b.children[i]); })(B, L2);
B._k = Object.assign({}, B._k); L2._k = Object.assign({}, L2._k); L2._w = [tp, tp + .7]; 
live(B, function (t) { B.style.clipPath = t < tp ? "none" : "polygon(0 0," + jag.map(p => p[0] + "% " + p[1] + "%").join(",") + ",0 100%)"; }); L2.style.clipPath = "polygon(100% 0," + jag.map(p => p[0] + "% " + p[1] + "%").join(",") + ",100% 100%)";
to(B, tp, .5, { x: [0, -1250], rz: [0, -17] }, "in"); to(L2, tp, .5, { x: [0, 1250], rz: [0, 17] }, "in"); sfx(tp, "rip", 1.1); shake(tp, 14, .3);
var pp = look(C, "../shots2/paper.png", 850, 1200, 640, "border-radius:14px;transform-origin:50% -30%"); to(pp, tp, 1.6, { rz: [15, -2.5], s: [1.06, 1.02] }, "el"); sfx(wt(3, 2) - .02, "cards", .6, .3, 14);
say([["real", wt(3, 1)], ["paper.", wt(3, 2), "co"]], wt(4, 2), { f: 186, y: 235, c: "dk", in: C, css: "left:132px", cut: 1 });
// 4. poster
var tq = wt(4, 2), D = h('<div class="full" style="background:#ffc23c"></div>'); show(D, tq, ls(5) + .3);
var po = look(D, "../shots2/poster.png", 900, 1240, 620, "border-radius:0"); to(po, tq, .2, { s: [2.9, 1], rz: [-16, 3], bx: [30, 0], by: [30, 0] }, "in"); to(po, tq, .05, { o: [0, 1] }, "lin"); to(po, tq + .2, 1.2, { s: [1, 1.06], rz: [3, 1] }, "lin"); sfx(tq + .19, "hit", .9); shake(tq + .19, 44, .5);
say([["A", tq], ["poster", tq], ["/", 0], ["that", wt(4, 3)], ["/", 0]], wt(4, 4) - .03, { f: 200, y: 232, c: "dk", in: D, css: "left:132px", m: "slam", cut: 1 });
var tw = wt(4, 4) - .05, sh = h('<div class="abs dk" style="left:40px;right:0;top:640px;z-index:70;font:800 330px/.8 Bri;font-stretch:75%;letter-spacing:-.05em;text-align:center;color:#fff;background:#1a0f3d;padding:70px 0 100px;transform:rotate(-7deg)">SHOUTS!</div>', D); show(sh, tw, 99); to(sh, tw, .16, { s: [3, 1], rz: [6, -7] }, "in"); to(sh, tw + .16, .5, { s: [1.1, 1] }, "el"); sfx(tw + .14, "hit", 1); shake(tw + .14, 60, .6);
// 5. carousel, whip pan
var tc = ls(5) - .08, E = h('<div class="full" style="background:#101114"></div>'); show(E, tc, G0 + .3); to(D, tc, .26, { x: [0, -1300], bx: [0, 110] }, "in"); D._w = [tq, tc + .26]; to(E, tc, .4, { x: [1300, 0], bx: [130, 0] }, "out5"); sfx(tc + .1, "whoosh", 1.1, .5, 400, 6500);
var cw = 1640, cr = h('<div class="abs p3" style="left:' + (600 - cw / 2) + 'px;top:560px;width:' + cw + 'px"></div>', E), IM = []; for (i = 0; i < 54; i++) { var im = h('<img src="car/' + ("00" + i).slice(-3) + '.jpg" style="position:absolute;left:0;top:0;width:100%">', cr); im.style.visibility = "hidden"; IM.push(im); }
live(cr, function (t) { var n = Math.max(0, Math.min(53, Math.floor((t - tc) * 30))); IM.forEach((q, i) => q.style.visibility = i === n ? "visible" : "hidden"); }); to(cr, tc, 1.8, { s: [.86, 1.12], ry: [-10, 8] }, "lin"); [0, 13, 26, 39].forEach(n => sfx(tc + n / 30 + .1, "whoosh", .32, .3, 500, 3000));
say([["spin", wt(5, 3)], ["in", wt(5, 4)], ["3D.", wt(5, 5), "g big"]], G0 + .3, { f: 200, y: 215, in: E, css: "left:132px", cut: 1 }); sfx(wt(5, 5), "tap", .8);
// 6. built from review cards
window.SEQ = [2, 3, 1, 4, 5, 6, 1];
window.SHAPES = { 2: { t: "NEW", h: 1.25, dot: "g" }, 3: { t: function (x) {
  x.fillStyle = "#fff"; x.fillRect(70, 200, 480, 320); x.clearRect(340, 300, 130, 220); x.fillStyle = "#0000ff"; x.fillRect(120, 300, 170, 130);
  for (var i = 0; i < 6; i++) { x.fillStyle = i % 2 ? "#ffff00" : "#0000ff"; x.beginPath(); x.moveTo(70 + i * 80, 40); x.lineTo(150 + i * 80, 40); x.lineTo(40 + (i + 1) * 90, 190); x.arc(40 + i * 90 + 45, 190, 45, 0, Math.PI); x.closePath(); x.fill(); } }, h: 1.9, d: .3, s: .66 },
  4: { t: "FREE", h: 1.1, k: "g", dot: "p" }, 5: { t: "14", h: 1.7, k: "g", dot: "p", d: .26, s: .7 } };
var P = [[G0, 0], [wt(6, 6) - .35, 0], [wt(6, 6) + .5, 1], [wt(7, 5) - .15, 1], [wt(7, 5) + .8, 2], [ls(8) - .3, 2], [ls(8) + .35, 3], [wt(8, 9) - .1, 3], [wt(8, 9) + .6, 4], [99, 4]];
function pat(t) { for (var i = 0; i < P.length - 1; i++) if (t < P[i + 1][0]) { var u = Math.max(0, (t - P[i][0]) / (P[i + 1][0] - P[i][0])); return P[i][1] + (P[i + 1][1] - P[i][1]) * u; } return 4; }
window.PLACE = function (st, vw, vh, d) { var t = window.GT || 0, k = Math.sin(t * 1.5) * .16; return [{ x: 0, y: -vh * .06, s: vw * .228, r: [.1, -.35 + k, .04] }, { x: 0, y: -vh * .075, s: vw * .4, r: [.12, -.45 + k * 2.4, 0] }, { x: 0, y: -vh * .085, s: vw * .43, r: [.02, -.3 + k * 3, .1] }, { x: 0, y: -vh * .06, s: vw * .2, r: [.1, -.3 + k, .04] }, { x: 0, y: -vh * .07, s: vw * .335, r: [.08, -.35 + k * 1.6, .03] }][Math.min(st, 4)] || d; };
GLW.push([G0, END]); GLF = function (t) { var p = pat(t), b = 0; [[G0, .34, .3]].concat([]).forEach(q => { var d = t - q[0]; if (d >= 0 && d < 1) b += q[1] * Math.exp(-d / q[2] * 3); }); return { p: Math.min(p, 5), target: p, intro: 1, time: t + 5, burst: b }; };
flash(G0, .18, "#8f7bff"); sfx(G0 + .02, "hit", .7); sfx(G0 - .12, "cards", .9, .6, 40); [[wt(6, 6), 1], [wt(7, 5) + .3, 1.1], [ls(8), 1], [wt(8, 9) + .2, .9]].forEach(q => { sfx(q[0] - .3, "cards", q[1], .85, 46); sfx(q[0], "whoosh", .4, .55, 200, 3500); });
sfx(wt(7, 5) + .75, "coin", 1); sfx(wt(7, 5) + .8, "shimmer", .7); sfx(ls(8) + .3, "hit", .55); sfx(wt(8, 9) + .55, "hit", .6);
say([["We're", wt(6, 0)], ["a", wt(6, 1)], ["/", 0], ["brand-new", wt(6, 2), "g"], ["/", 0], ["startup.", wt(6, 4)]], wt(6, 5) - .02, { f: 156, y: 190 });
say([["Built", wt(6, 7) - .1], ["for", wt(6, 9)], ["/", 0], ["small", wt(6, 10), "g"], ["/", 0], ["Shopify", wt(6, 11)], ["stores.", wt(6, 12)]], ls(7) - .03, { f: 146, y: 190 });
say([["Every", wt(7, 0)], ["review", wt(7, 1)], ["/", 0], ["builds", wt(7, 5)], ["your", wt(7, 6)], ["/", 0], ["golden", wt(7, 8), "g"], ["star.", wt(7, 9), "g"]], ls(8) - .05, { f: 150, y: 190 });
say([["Start", wt(8, 0)], ["free.", wt(8, 2), "g"]], wt(8, 3) + .02, { f: 200, y: 220 });
say([["Or", wt(8, 3) + .05], ["all", wt(8, 5) - .08], ["of", wt(8, 5)], ["Pro,", wt(8, 7), "g"], ["/", 0], ["free", wt(8, 8)], ["for", wt(8, 9)]], END - .02, { f: 160, y: 200 });
var dd = h('<div class="abs g" style="left:0;right:0;top:1390px;text-align:center;font:800 190px/1 Bri;font-stretch:86%;letter-spacing:-.04em;z-index:60">days</div>'); show(dd, wt(8, 11) - .05, END); to(dd, wt(8, 11) - .05, .3, { y: [120, 0], o: [0, 1], s: [.7, 1] }, "back"); sfx(wt(8, 11), "pop", .7);
endcard(END, { type: .3 });
window.AUDIO = { voice: VO, music: { bpm: 124, prog: [[42, 66, 69, 73], [38, 66, 69, 74], [45, 64, 69, 73], [40, 64, 68, 71]], drops: [HIT], breaks: [[ls(8) - .55, ls(8)]], gain: .44, seed: 5 } };
