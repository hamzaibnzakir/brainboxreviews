/* BrainBox Reviews: the reviews carousel in 3D. No dependencies, loaded by bb-carousel.js once the page
   is idle. Every review keeps its own HTML card. This file only moves those cards around the store's
   star, and draws what HTML can't: a star made of hundreds of tiny cards, and the edges of the glass. */
(function () {
  "use strict";
  var P = 1200; // CSS perspective, shared with the shaders
  var TAU = Math.PI * 2;
  var LAYER = 2000; // z-index of the front card
  // Places on the ring: at most (further reviews change over at the back) and at least (a column needs sides).
  var LOOKS = { glass: { most: 7, least: 3 }, paper: { most: 9, least: 3 }, poster: { most: 8, least: 6 } };

  function mod(a, b) { return ((a % b) + b) % b; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function noise(i) { return mod(Math.sin(i * 12.9898 + 4.1) * 43758.5453, 1); }
  function make(cls, parent) { var e = document.createElement("div"); e.className = cls; e.setAttribute("aria-hidden", "true"); parent.appendChild(e); return e; }

  window.__brainboxShow = function (o) {
    var look = LOOKS[o.look] ? o.look : "glass", L = LOOKS[look];
    var stage = o.stage, track = o.track, cards = o.cards, n = cards.length, side = o.rtl ? -1 : 1, still = o.still;
    var slots = Math.max(n, L.least), places = Math.min(slots, L.most), turn = TAU / places;
    var star = stage.querySelector(".bb-show__star"), blanks = [], strings = [], hoop, gl = null;
    var W, H, cw, ch, cy, Rx, Rz, drag; // CSS pixels; drag is pixels per place
    var pos = o.first, target = pos, vel = 0, was = 0; // in places round the ring
    var hand = null, busy = false, seen = false, playing = false, raf = 0, last = 0, gone = false;
    var born = 0, open = still ? 1 : 0, from = [], front = -1, own = false, stir = 0, clock = 0, slow = 0, skip = 0;
    var home = [], scrolled = track.scrollLeft;
    var tilt = [0, 0], lean = [0, 0]; // pointer, raw and eased
    var swing = cards.map(function () { return [0, 0]; });

    // sizes
    function measure() {
      W = stage.clientWidth; H = stage.clientHeight;
      cw = cards[0].offsetWidth; ch = cards[0].offsetHeight;
      home = cards.concat(blanks).map(function (c) { return c.offsetLeft - scrolled + cw / 2 - W / 2; });
      cy = parseFloat(getComputedStyle(stage).getPropertyValue("--cy")) || 0;
      if (look === "poster") {
        Rx = Rz = cw / 2 / Math.tan(Math.PI / places);
        drag = Rx * turn;
      } else {
        Rx = clamp(W * 0.5 - 24, cw * 0.86, 620);
        Rz = Math.max(Rx * 0.7, 250);
        drag = Math.max(Rx * Math.sin(turn), 170);
      }
      if (hoop) {
        hoop.style.width = 2 * Rx + "px"; hoop.style.height = 2 * Rz + "px";
        hoop.style.transform = at(0, rope(), -Rz) + " rotateX(90deg)";
      }
      if (star) star.style.zIndex = Math.round(LAYER - Rz);
      if (gl) gl.size(W, H);
      wake();
    }
    function rope() { return -(H / 2 + cy) + 34; } // where threads hang from

    // poses
    // Cards stay laid out in the row and only transforms move them, so nothing counts as a layout shift.
    // home[i] is how far a card's place in the row is from the middle.
    function at(x, y, z, i) { return (i === undefined ? "translate(-50%,-50%)" : "translateX(" + -home[i].toFixed(2) + "px)") + " perspective(" + P + "px) translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px," + z.toFixed(2) + "px)"; }
    function deg(axis, v) { return " rotate" + axis + "(" + v.toFixed(3) + "deg)"; }

    function place(dt) {
      var slabs = [], all = cards.concat(blanks), push = vel - was, grow = ease(0, 1, open);
      was = vel;
      for (var i = 0; i < all.length; i++) {
        var c = all[i], k = mod(i - pos + slots / 2, slots) - slots / 2, a = k * turn;
        var near = Math.max(0, 1 - Math.abs(k)), cos = Math.cos(a), sin = Math.sin(a) * side, deep = (1 - cos) / 2;
        var show = slots > places ? 1 - ease(places / 2 - 0.9, places / 2 - 0.15, Math.abs(k)) : 1;
        if (look === "poster" && cos < 0.12) show = 0;
        // Photos load a little before their card comes round.
        if (!c.bbReady && Math.abs(k) < places / 2 + 1) { c.bbReady = 1; var img = c.querySelector("img"); if (img) img.loading = "eager"; }
        if (show <= 0) { off(c, strings[i]); continue; }
        var x = Rx * sin, z = -Rz * (1 - cos), y = 0, ry = 0, rx = 0, rz = 0, tf, blur = 0;
        if (look === "poster") {
          ry = a * side * 57.2958;
          c.style.setProperty("--shade", (deep * 0.8 + (sin > 0 ? 0.08 * sin : 0)).toFixed(3));
        } else if (look === "glass") {
          y = -deep * (W < 600 ? 80 : 210);
          ry = 30 * sin; blur = clamp(Math.abs(k) - 1.15, 0, 1) * deep * 5;
          rx = lean[1] * -3 * near; ry += lean[0] * 5 * near;
        } else {
          // Each card is a pendulum on its own thread.
          var w = swing[i] || [0, 0], len = 6.5 + noise(i) * 2;
          w[1] += (-len * len * w[0] - 1.5 * w[1]) * dt - clamp(push, -2.5, 2.5) * 0.34; w[0] = clamp(w[0] + w[1] * dt, -0.5, 0.5);
          if (Math.abs(w[0]) + Math.abs(w[1]) < 0.0012) w[0] = w[1] = 0; else busy = true;
          var breeze = playing ? Math.sin(clock * (0.7 + noise(i) * 0.5) + i * 2) * 0.9 * (1 - near) : 0;
          y = (1 - near) * ((noise(i + 9) - 0.5) * 120 - deep * 40);
          rz = w[0] * 57.3 * side * (0.35 + 0.65 * cos) + breeze + (1 - near) * (noise(i + 3) - 0.5) * 5;
          rx = w[0] * 30 * sin;
          ry = 26 * sin + (1 - near) * (noise(i + 5) - 0.5) * 26;
          blur = clamp(Math.abs(k) - 1.6, 0, 1) * deep * 2.4;
        }
        if (grow < 1 && from[i] !== undefined) { // the row curls up into the ring
          x = from[i] + (x - from[i]) * grow; y *= grow; z *= grow; ry *= grow; rx *= grow; rz *= grow; blur *= grow;
          show = 1 - (1 - show) * grow;
        } else if (grow < 1) show *= grow;
        if (look === "paper") {
          var top = rope(), hang = y - top - ch / 2;
          tf = deg("Z", rz) + deg("X", rx);
          strings[i].style.transform = at(x, top, z) + tf + " translateY(50px) scaleY(" + (hang / 100).toFixed(4) + ")";
          strings[i].style.opacity = show * grow; strings[i].style.zIndex = Math.round(LAYER + z);
          tf = at(x, top, z, i) + tf + " translateY(" + (hang + ch / 2).toFixed(2) + "px)" + deg("Y", ry);
        } else tf = at(x, y, z, i) + deg("Y", ry) + deg("X", rx);
        // At rest the front card has no 3D left in it, so its text is sharp.
        var rest = Math.abs(k) < 0.0005 && !rz && !rx && Math.abs(ry) < 0.05 && Math.abs(y) < 0.01 && grow === 1;
        if (rest) tf = "translateX(" + (Math.round((W - cw) / 2) - (W - cw) / 2 - home[i]).toFixed(2) + "px)";
        c.style.transform = tf;
        c.style.zIndex = Math.round(LAYER + z);
        c.style.opacity = show.toFixed(3);
        blur = Math.round(blur * 2) / 2;
        if (c.bbBlur !== blur) { c.bbBlur = blur; c.style.filter = blur ? "blur(" + blur + "px)" : ""; }
        c.classList.remove("is-off");
        c.classList.toggle("is-rest", rest);
        if (look === "glass" && cos > -0.05) slabs.push([x, y, z, ry / 57.2958, rx / 57.2958, show]);
      }
      return slabs;
    }
    function off(c, s) { c.classList.add("is-off"); c.style.opacity = 0; if (s) s.style.opacity = 0; }

    function setFront() {
      var i = mod(Math.round(target), slots);
      if (i === front || i >= n) return;
      cards.forEach(function (c, j) {
        c.classList.toggle("is-front", j === i);
        c.querySelectorAll("a, button").forEach(function (b) { b.tabIndex = j === i ? 0 : -1; });
      });
      if (front >= 0) o.onFront(i, own);
      front = i; own = false;
    }

    // motion
    function frame(now) {
      raf = 0;
      if (gone) return;
      var real = last ? (now - last) / 1000 : 0.016, dt = Math.min(real, 0.05);
      last = now; busy = false;
      if (open < 1) { open = Math.min(1, open + dt / 0.95); busy = true; }
      if (!hand) {
        if (still) { pos = target; vel = 0; }
        for (var j = 0; j < 4 && (pos !== target || vel); j++) { // small steps keep the spring calm
          vel += ((target - pos) * 52 - vel * 12.6) * dt / 4; pos += vel * dt / 4;
          if (Math.abs(target - pos) < 0.0006 && Math.abs(vel) < 0.006) { pos = target; vel = 0; }
        }
      } else if (hand.on && now - hand.t > 60) vel *= 0.8;
      if (pos !== target || hand) busy = true;
      var fast = still ? 0 : clamp((Math.abs(vel) - 2.2) / 9, 0, 1);
      stir += (fast - stir) * (1 - Math.exp(-dt * (fast > stir ? 9 : 2.6)));
      if (stir > 0.002) busy = true; else stir = 0;
      for (j = 0; j < 2; j++) { lean[j] += (tilt[j] - lean[j]) * (1 - Math.exp(-dt * 7)); if (Math.abs(tilt[j] - lean[j]) > 0.004) busy = true; else lean[j] = tilt[j]; }
      if (playing) clock += dt;
      var slabs = place(dt);
      if (look === "poster" && star) star.style.transform = "translate(-50%,-50%) rotate(" + (pos * 72 * side).toFixed(2) + "deg)";
      if (look === "paper" && star) star.style.transform = at(0, star.bbY || 0, -Rz) + deg("Y", Math.sin(pos * Math.PI) * 40 + Math.sin(clock * 0.6) * 14) + deg("Z", clamp(-vel * 1.6, -14, 14) * side);
      if (gl) {
        born += dt;
        var form = still ? 1 : ease(0, 1.7, born);
        if (form < 1) busy = true;
        // Every other frame is enough for the slow sway.
        if (busy || !playing || skip++ % 2) gl.draw(pos * Math.PI * side - 0.2 + Math.sin(clock * 0.5) * 0.3, stir * 0.8 + (1 - form) * 1.1, slabs, lean, cy, -Rz);
        // Too slow: fewer pixels first, then a star that stands still.
        slow = real > 0.05 && real < 1 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 24) { slow = 0; if (gl.lighter()) { gl.draw(-0.2, 0, [], [0, 0], cy, -Rz); stage.classList.remove("is-frosted"); gl = null; } }
      }
      if (busy || (playing && (gl || look === "paper"))) wake(); else last = 0;
    }
    function wake() { if (!raf && seen && !gone) raf = requestAnimationFrame(frame); }

    function real(t, dir) { // blank sides can't be stopped at
      for (var j = 0; j < slots; j++) {
        if (mod(t + j * dir, slots) < n) return t + j * dir;
        if (mod(t - j * dir, slots) < n && j) return t - j * dir;
      }
      return t;
    }
    function go(t, mine) { target = t; own = !!mine; setFront(); wake(); }
    function goTo(i, mine) { go(pos + mod(i - pos + slots / 2, slots) - slots / 2, mine); target = Math.round(target); }
    function next(dir, mine) { var t = Math.round(target) + dir; while (mod(t, slots) >= n) t += dir; go(t, mine); }
    function settle(start, least) {
      var v = clamp(vel, -13, 13), t = Math.round(pos + v * 0.34), way = pos - start;
      // A flick or a long pull always moves on, unless it was pulling back.
      if (t === Math.round(start) && way * v >= 0 && (Math.abs(v) > 0.7 || Math.abs(way) > least)) t += way > 0 ? 1 : -1;
      vel = v; go(real(t, v < 0 ? -1 : 1), true);
    }

    // hands
    var tap = 0, moved = false, rolling = 0;
    track.addEventListener("pointerdown", function (e) {
      moved = false;
      // A second press selects text instead.
      if (e.button || hand || (e.pointerType === "mouse" && e.timeStamp - tap < 400)) return;
      tap = e.timeStamp;
      hand = { id: e.pointerId, x: e.clientX, y: e.clientY, pos: pos, on: false, t: 0 };
    });
    window.addEventListener("pointermove", function (e) {
      if (!hand || e.pointerId !== hand.id) return;
      var dx = e.clientX - hand.x, dy = e.clientY - hand.y;
      if (!hand.on) {
        if (Math.abs(dy) > 7 && Math.abs(dy) > Math.abs(dx)) { hand = null; return; }
        if (Math.abs(dx) < 6) return;
        hand.on = moved = true; hand.x += dx > 0 ? 6 : -6; hand.t = performance.now(); hand.pos = pos; vel = 0;
        dx = e.clientX - hand.x;
        try { track.setPointerCapture(hand.id); } catch (_) { /* the pointer has already left */ }
        window.getSelection().removeAllRanges();
        stage.classList.add("is-held"); o.onGrab();
      }
      var now = performance.now(), to = hand.pos - side * dx / drag, dt = Math.max(now - hand.t, 4) / 1000;
      vel += ((to - pos) / dt - vel) * 0.4; pos = to; target = pos; hand.t = now;
      wake();
    }, { passive: true });
    function drop(e) {
      if (!hand || e.pointerId !== hand.id) return;
      var was_ = hand; hand = null; stage.classList.remove("is-held");
      if (was_.on) settle(was_.pos, 0.24);
    }
    window.addEventListener("pointerup", drop); window.addEventListener("pointercancel", drop);
    track.addEventListener("dragstart", function (e) { e.preventDefault(); });
    track.addEventListener("click", function (e) {
      var c = e.target.closest(".bb-card"), i = cards.indexOf(c);
      if (moved || (i >= 0 && i !== front)) { e.preventDefault(); e.stopPropagation(); }
      if (!moved && i >= 0 && i !== front) { o.onGrab(); goTo(i, true); }
    }, true);
    track.addEventListener("wheel", function (e) {
      var dx = e.deltaMode ? e.deltaX * 30 : e.deltaX;
      if (Math.abs(dx) < 1 || Math.abs(dx) < Math.abs(e.deltaY) * 1.2) return;
      e.preventDefault(); o.onGrab();
      if (!rolling) hand = { id: -1, on: true, pos: pos, t: 0 };
      hand.t = performance.now(); pos += side * clamp(dx, -90, 90) / drag * 0.8; target = pos; vel += (side * dx / drag * 14 - vel) * 0.2;
      clearTimeout(rolling);
      rolling = setTimeout(function () { var h = hand; rolling = 0; hand = null; if (h) settle(h.pos, 0.1); }, 130);
      wake();
    }, { passive: false });
    track.addEventListener("keydown", function (e) {
      var k = e.key, dir = k === "ArrowRight" ? side : k === "ArrowLeft" ? -side : 0;
      if (e.target !== track && !dir) return;
      if (dir) next(dir, true); else if (k === "Home") goTo(0, true); else if (k === "End") goTo(n - 1, true); else return;
      e.preventDefault(); o.onGrab();
    });
    track.addEventListener("focusin", function (e) { var i = cards.indexOf(e.target.closest(".bb-card")); if (i >= 0 && i !== front) goTo(i); });
    stage.addEventListener("scroll", function () { stage.scrollLeft = stage.scrollTop = 0; });
    if (!still && look === "glass" && window.matchMedia("(hover: hover)").matches) {
      stage.addEventListener("pointermove", function (e) { var r = stage.getBoundingClientRect(); tilt = [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]; wake(); }, { passive: true });
      stage.addEventListener("pointerleave", function () { tilt = [0, 0]; wake(); });
    }

    // from row to ring
    var nearest = 1e9;
    cards.forEach(function (c, i) {
      var x = c.offsetLeft - scrolled + (c.offsetWidth - stage.clientWidth) / 2;
      if (Math.abs(x) < stage.clientWidth) from[i] = x;
      if (Math.abs(x) < nearest) { nearest = Math.abs(x); pos = target = i; }
    });
    for (var b = n; b < slots; b++) {
      var blank = make("bb-card bb-card--blank", track);
      blank.setAttribute("data-ink", b % 3);
      if (star) blank.appendChild(star.firstChild.cloneNode(true));
      blanks.push(blank);
    }
    if (look === "paper") {
      cards.forEach(function () { strings.push(make("bb-show__string", stage)); });
      hoop = make("bb-show__hoop", stage);
    }
    stage.classList.add("is-3d");
    track.scrollLeft = 0; track.style.left = -scrolled + "px";
    if (still) from = [];
    setFront();

    var tiny = navigator.connection && navigator.connection.saveData;
    function light() {
      if (gl || look !== "glass" || tiny || gone || document.querySelectorAll("canvas[data-bb-gl]").length > 1) return;
      try { gl = Star(stage, o.root); } catch (e) { gl = null; if (window.console) console.error("[BrainBox]", e); }
      if (gl) { born = 0; gl.size(W, H); gl.canvas.style.zIndex = Math.round(LAYER - Rz); gl.lost = function () { gl = null; }; }
    }
    measure();
    if (star && look === "paper") star.bbY = W < 600 ? 0 : -ch * 0.1;
    place(0); // before the next paint, so nothing jumps
    light();

    var ro = window.ResizeObserver ? new ResizeObserver(function () { if (stage.clientWidth !== W || cards[0].offsetWidth !== cw) measure(); }) : null;
    if (ro) ro.observe(stage);
    // Off screen nothing runs, and after a while the graphics memory goes back.
    var rest, io = new IntersectionObserver(function (es) {
      seen = es[es.length - 1].isIntersecting; last = 0;
      clearTimeout(rest);
      if (seen) { light(); wake(); } else if (gl) rest = setTimeout(function () { if (gl) gl.free(); gl = null; }, 15000);
    }, { rootMargin: "80px" });
    io.observe(stage);

    return {
      step: next,
      idle: function (on) { playing = on && !still; wake(); },
      free: function () { gone = true; io.disconnect(); if (ro) ro.disconnect(); if (gl) gl.free(); gl = null; }
    };
  };

  // the star
  // A paper lantern: flat facets laid with rows of small cards, cut off where a facet ends so the outline
  // stays sharp. A lit star inside shows through the gaps.
  function rim(i) { var t = Math.PI * (0.5 + i / 5), r = i % 2 ? 0.5 : 1; return [Math.cos(t) * r, Math.sin(t) * r]; }
  function starCards(w, h) {
    var out = [];
    for (var f = 0; f < 20; f++) {
      var p = [[0, 0], rim(f % 10), rim(f % 10 + 1)];
      out.push(0, 0, f, -1);
      for (var row = 0, y; (y = row * h - 0.98) < 1; row++) for (var x = -1 - w * mod(row * 0.5 + f * 0.37, 1); x < 1; x += w) {
        if (p.every(function (q, k) {
          var z = p[(k + 1) % 3], a = q[1] - z[1], d = z[0] - q[0];
          return a * (x - q[0]) + d * (y - q[1]) + (Math.abs(a) * w + Math.abs(d) * h) / 2 > 0.01;
        })) out.push(x, y, f, noise(f * 97 + row * 13 + x));
      }
    }
    return new Float32Array(out);
  }

  var HEAD = "#version 300 es\nprecision highp float;";
  // uV: half the canvas, front card's offset, depth of the star
  var SEE = "uniform vec4 uV;vec4 see(vec3 p){float w=1.-p.z/" + P + ".;return vec4(p.x/uV.x,-(p.y+uV.z*w)/uV.y,-p.z/2400.*w,w);}";
  // a: place on its facet, facet, seed (-1 is the lit star inside). uS: radius, turn, scatter, height
  var CARD_VS = HEAD + SEE + "layout(location=0)in vec2 q;layout(location=1)in vec4 a;" +
    "uniform vec4 uS;uniform vec2 uK;out vec2 u;out vec3 E,N;out float R;flat out float s;flat out vec2 H;" +
    "float h(float x){return fract(sin(x*78.233)*43758.5453);}" +
    "vec3 rot(vec3 v,vec3 k,float t){return v*cos(t)+cross(k,v)*sin(t)+k*dot(k,v)*(1.-cos(t));}" +
    "vec3 rim(float i){i=i*.6283185+1.570796;return vec3(cos(i),sin(i),0.);}" +
    "void main(){s=a.w;float i=mod(a.z,10.),m=mod(i,2.)*.5,f=uS.z;vec3 y=vec3(0.,1.,0.),A=vec3(0.,0.,a.z<9.5?.34:-.34),B=rim(i)*(1.-m),C=rim(i+1.)*(.5+m)," +
    "n=normalize(cross(B-A,C-A)),X=normalize(cross(y,n)),Y=cross(n,X),c=vec3(a.xy,A.z-dot(n.xy,a.xy)/n.z);" +
    "H=uK/vec2(X.x,Y.y);vec3 l=X*q.x*H.x+Y*q.y*H.y,p=s<0.?q.y>0.?C:q.x>0.?B:A:c+l;" +
    "E=vec3(dot(cross(n,normalize(B-A)),p-A),dot(cross(n,normalize(C-B)),p-B),dot(cross(n,normalize(A-C)),p-C));R=length(p.xy);" +
    "float z=sign(A.z);u=vec2(q.x*z,q.y);" +
    "if(s<0.){p*=1.-.35*min(f,1.);}else{" +
    "float s2=h(s+1.),s3=h(s+2.),g=f*(.3+.7*s3);vec3 k=normalize(vec3(s,s2,s3)-.5);float t=g*(4.+7.*s2);l=rot(l,k,t);" +
    "p=c+n*z*(.005+.006*s3)+l+(normalize(c+(vec3(s2,s3,s)-.5)*.7)*(.2+1.7*s2)+vec3(0.,.25,.5*(s3-.3)))*g;n=rot(n,k,t);}" +
    "N=rot(rot(n,y,uS.y),vec3(1.,0.,0.),.1);p=rot(rot(p,y,uS.y),vec3(1.,0.,0.),.1);" +
    "gl_Position=see(vec3(p.x*uS.x,uS.w-p.y*uS.x,uV.w+p.z*uS.x));}";
  var CARD_FS = HEAD + "in vec2 u;in vec3 E,N;in float R;flat in float s;flat in vec2 H;uniform vec3 uC;uniform vec2 uL;out vec4 o;" +
    "void main(){vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.),hot=mix(uC,vec3(1.,.99,.93),.6);" +
    "float lamp=exp(-R*R*2.7),key=smoothstep(.24,.82,.5+.5*dot(n,normalize(vec3(-.7+uL.x*.5,.5-uL.y*.4,.5))));" +
    "vec3 lit=mix(vec3(.48,.37,.37),vec3(1.13,1.11,1.07),key);" +
    "if(s<0.){o=vec4(min(mix(uC*lit*.78,hot,lamp),1.),1.);return;}" +
    "vec2 g=(1.-abs(u))*H-.0022;float d=min(min(min(E.x,E.z)-.004,min(E.y-.011,min(g.x,g.y))),(g.x+g.y-.012)*.7),v=fract(s*7.3);" +
    "float a=clamp(d/fwidth(d)+.5,0.,1.);if(a<.02)discard;" +
    "vec3 b=uC*(.9+.16*v);if(v>.9)b=mix(b,vec3(1.),.4);" +
    "vec2 z=vec2((u.x+.82)/.26,(u.y-.48)*2.3);float k=floor(z.x),ln=floor((u.y+.72)/.36);" + // dots and lines of print
    "float ink=k>=0.&&k<5.?smoothstep(.36,.28,length(vec2(fract(z.x)-.5,z.y))):0.;" +
    "if(ln>=0.&&ln<2.)ink=max(ink,smoothstep(.24,.18,abs(fract((u.y+.72)/.36)-.5))*step(-.8,u.x)*step(u.x,.3+.45*fract(s*31.+ln*.37)));" +
    "vec3 c=mix(b,b*.5,ink*.5)*lit;c=mix(c,hot,lamp*.72*(1.-ink*.6));" +
    "c*=1.-.16*smoothstep(.4,1.,u.y);c=mix(c,hot,.45*smoothstep(.007,.001,d)*(.3+key*.7));" +
    "o=vec4(min(c,1.),a);}";
  // A slab of glass, exactly under its HTML card. The rim bends what's behind it. uB: half size, radius, set back
  var SLAB_VS = HEAD + SEE + "layout(location=0)in vec2 q;uniform vec4 uB;uniform vec3 uT;uniform vec2 uA;out vec2 l;" +
    "void main(){l=q*(uB.xy+3.);vec3 p=vec3(l,-uB.w);float c=cos(uA.y),s=sin(uA.y);p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);" +
    "c=cos(uA.x);s=sin(uA.x);p=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);gl_Position=see(p+uT);}";
  var SLAB_FS = HEAD + "in vec2 l;uniform vec4 uB;uniform vec3 uC,uP;uniform vec2 uR,uL;uniform float uO;uniform sampler2D uT0;out vec4 o;" +
    "void main(){vec2 q=abs(l)-uB.xy+uB.z;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-uB.z,w=fwidth(d);" +
    "float a=clamp(.5-d/w,0.,1.)*uO;if(a<.01)discard;" +
    "vec2 n=(q.x>0.&&q.y>0.?normalize(q):q.x>q.y?vec2(1.,0.):vec2(0.,1.))*sign(l);" +
    "vec2 L=normalize(vec2(-.6,-.8)+uL*.9);float hi=max(dot(n,L),0.),lo=max(-dot(n,L),0.),line=smoothstep(2.2,.3,abs(d+1.1));" +
    "if(uB.w>4.){float e=line*.5*a;o=vec4(mix(vec3(1.),uC,lo)*e,e);return;}" + // back edge
    "float t=clamp(1.+d/20.,0.,1.),k=t*t;vec2 uv=gl_FragCoord.xy/uR,f=vec2(-n.x,n.y)*k*64./uR*uB.w;" +
    "vec4 r=textureLod(uT0,uv+f*.82,0.),g=textureLod(uT0,uv+f,0.),b=textureLod(uT0,uv+f*1.2,0.);" +
    "float A=max(g.a,max(r.a,b.a));vec4 c=vec4(vec3(r.r,g.g,b.b)+uP*(1.-vec3(r.a,g.a,b.a)),1.)*A;" +
    // Frosting. Steadier than a CSS backdrop filter.
    "if(t<.5){vec4 z=vec4(0.);for(int i=0;i<10;i++){float e=float(i)*2.4;z+=textureLod(uT0,uv+vec2(cos(e),sin(e))*sqrt(float(i)+.5)*8.*uB.w/uR,3.5);}c=mix(z*.1,c,smoothstep(.2,.45,t));}" +
    "float glow=k*.34*lo;c+=vec4(uC*glow,glow)*(1.-c.a);" +
    "float sh=line*(.18+.95*pow(hi,2.)+.5*pow(lo,3.))+k*.3*pow(hi,3.);c=c*(1.-sh)+vec4(sh);o=min(c,1.)*a;}";

  function Star(stage, root) {
    var canvas = document.createElement("canvas"), g = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!g) return null;
    canvas.className = "bb-show__gl"; canvas.setAttribute("aria-hidden", "true"); canvas.setAttribute("data-bb-gl", "");
    var W = 1, H = 1, dpr = 1, max = 2, tex, msaa, flat, rbs = [], small = stage.clientWidth < 600;
    function colour(name) {
      var i = document.createElement("i"); i.style.color = "var(" + name + ")"; root.appendChild(i);
      var c = getComputedStyle(i).color.match(/[\d.]+/g).slice(0, 3).map(function (v) { return v / 255; }); i.remove(); return c;
    }
    var rgb = colour("--bb-star"), page = colour("--bb-page");
    var radius = parseFloat(getComputedStyle(stage.querySelector(".bb-card")).borderTopLeftRadius) || 1;

    function program(vs, fs) {
      var p = g.createProgram(), u = {};
      [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]].forEach(function (x) { var s = g.createShader(x[0]); g.shaderSource(s, x[1]); g.compileShader(s); g.attachShader(p, s); });
      g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error("shader");
      for (var i = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i--;) { var a = g.getActiveUniform(p, i); u[a.name] = g.getUniformLocation(p, a.name); }
      return { p: p, u: u };
    }
    var cardP = program(CARD_VS, CARD_FS), slabP = program(SLAB_VS, SLAB_FS), cut = small ? 1.12 : 0.9, data = starCards(0.128 * cut, 0.08 * cut), count = data.length / 4;
    var vao = g.createVertexArray(); g.bindVertexArray(vao);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW);
    g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 4, g.FLOAT, false, 0, 0); g.vertexAttribDivisor(1, 1);
    stage.appendChild(canvas);

    function targets() {
      rbs.forEach(function (r) { g.deleteRenderbuffer(r); }); g.deleteTexture(tex); g.deleteFramebuffer(msaa); g.deleteFramebuffer(flat);
      var F = g.FRAMEBUFFER, B = g.RENDERBUFFER, T = g.TEXTURE_2D, C = g.COLOR_ATTACHMENT0, w = canvas.width, h = canvas.height;
      g.bindFramebuffer(F, msaa = g.createFramebuffer());
      rbs = [[g.RGBA8, C], [g.DEPTH_COMPONENT16, g.DEPTH_ATTACHMENT]].map(function (x) {
        var r = g.createRenderbuffer(); g.bindRenderbuffer(B, r); g.renderbufferStorageMultisample(B, Math.min(4, g.getParameter(g.MAX_SAMPLES)), x[0], w, h);
        g.framebufferRenderbuffer(F, x[1], B, r); return r;
      });
      g.bindTexture(T, tex = g.createTexture()); g.texStorage2D(T, 5, g.RGBA8, w, h);
      g.texParameteri(T, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(T, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      g.bindFramebuffer(F, flat = g.createFramebuffer()); g.framebufferTexture2D(F, C, T, tex, 0);
    }
    function copy(from, to) {
      var w = canvas.width, h = canvas.height;
      g.bindFramebuffer(g.READ_FRAMEBUFFER, from); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, to); g.blitFramebuffer(0, 0, w, h, 0, 0, w, h, g.COLOR_BUFFER_BIT, g.NEAREST);
    }
    function size(w, h) {
      W = w; H = h; dpr = Math.min(window.devicePixelRatio || 1, max, Math.sqrt(2.6e6 / (w * h)));
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); targets();
    }
    function draw(angle, scatter, slabs, lean, cy, deep) {
      // It stands where the HTML star does, so CSS frames both.
      var w = canvas.width, h = canvas.height, card = stage.querySelector(".bb-card"), u = cardP.u, el = stage.querySelector(".bb-show__star");
      var far = 1 - deep / P, on = el.offsetWidth * 0.47;
      g.viewport(0, 0, w, h);
      g.bindFramebuffer(g.FRAMEBUFFER, msaa); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      g.enable(g.DEPTH_TEST); g.enable(g.BLEND); g.useProgram(cardP.p);
      // Coverage smooths cut edges. Alpha adds up, so they stay solid over the lamp.
      g.enable(g.SAMPLE_ALPHA_TO_COVERAGE); g.blendFuncSeparate(g.ONE, g.ZERO, g.ONE, g.ONE);
      g.uniform4f(u.uV, W / 2, H / 2, cy, deep); g.uniform4f(u.uS, on * far, angle + lean[0] * 0.3, scatter, (el.offsetTop + el.offsetWidth / 2 - H / 2 - cy) * far);
      g.uniform2f(u.uK, 0.064 * cut, 0.04 * cut); g.uniform3fv(u.uC, rgb); g.uniform2fv(u.uL, lean);
      g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, count);
      g.disable(g.SAMPLE_ALPHA_TO_COVERAGE); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
      copy(msaa, flat); copy(flat, null);
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.generateMipmap(g.TEXTURE_2D); g.disable(g.DEPTH_TEST); g.useProgram(slabP.p); u = slabP.u;
      g.uniform4f(u.uV, W / 2, H / 2, cy, deep); g.uniform3fv(u.uC, rgb); g.uniform3fv(u.uP, page); g.uniform2f(u.uR, w, h); g.uniform2fv(u.uL, lean);
      slabs.sort(function (a, b) { return a[2] - b[2]; }).forEach(function (s) {
        g.uniform3f(u.uT, s[0], s[1], s[2]); g.uniform2f(u.uA, s[3], s[4]); g.uniform1f(u.uO, s[5]);
        [16, dpr].forEach(function (back) { g.uniform4f(u.uB, card.offsetWidth / 2, card.offsetHeight / 2, radius, back); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); });
      });
      stage.classList.add("is-lit", "is-frosted");
    }
    var api = {
      canvas: canvas, size: size, draw: draw, lost: null,
      lighter: function () { if (max > 1) { max = 1; size(W, H); return false; } return true; },
      free: function () { api.lost = null; stage.classList.remove("is-lit", "is-frosted"); canvas.remove(); var x = g.getExtension("WEBGL_lose_context"); if (x && !g.isContextLost()) x.loseContext(); }
    };
    canvas.addEventListener("webglcontextlost", function () { var f = api.lost; api.free(); if (f) f(); });
    return api;
  }
})();
