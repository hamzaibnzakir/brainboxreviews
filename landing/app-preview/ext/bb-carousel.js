/* BrainBox Reviews: the reviews carousel. Loaded by brainbox.js, only where the block is used.
   Draws a row of cards that scrolls with CSS alone. When the merchant wants it in 3D, the same cards
   go to bb-show.js once the page is idle. If that file never comes, the row stays as it is. */
(function () {
  "use strict";
  var K, h, append, clear, t, plural, stars, flag, icon, seal, lightbox, openDialog, reviewCard, productUrl;
  function take(kit) {
    K = kit; h = kit.h; append = kit.append; clear = kit.clear; t = kit.t; plural = kit.plural; stars = kit.stars; flag = kit.flag; icon = kit.icon;
    seal = kit.seal; lightbox = kit.lightbox; openDialog = kit.openDialog; reviewCard = kit.reviewCard; productUrl = kit.productUrl;
    for (var k in EXTRA) kit.ICONS[k] = EXTRA[k];
  }

  var ARROW = '<path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
  var EXTRA = {
    prev: ARROW,
    next: '<g transform="matrix(-1 0 0 1 20 0)">' + ARROW + "</g>",
    pause: '<path d="M7 5v10M13 5v10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    play: '<path d="M7 4.6v10.8L15.6 10Z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'
  };
  // Everything turns round the store's star. Its ten facets are only drawn by the paper look.
  function starShape() {
    var p = [], out = "", i, a, r;
    for (i = 0; i < 10; i++) { r = i % 2 ? 47 : 94; a = Math.PI * (i / 5 - 0.5); p.push((Math.cos(a) * r).toFixed(1) + " " + (Math.sin(a) * r).toFixed(1)); }
    for (i = 0; i < 10; i++) out += '<path class="bb-facet" d="M0 0L' + p[i] + "L" + p[(i + 1) % 10] + 'Z"/>';
    var el = h("div", { class: "bb-show__star", "aria-hidden": "true" });
    el.innerHTML = '<svg viewBox="-100 -100 200 200"><path d="M' + p.join("L") + 'Z"/>' + out + "</svg>";
    return el;
  }

  function rgbOf(el, css) {
    var probe = h("i", { style: "color:" + css });
    el.appendChild(probe);
    var m = getComputedStyle(probe).color.match(/[\d.]+/g);
    probe.remove();
    return m && m.length > 2 && !(m[3] < 0.5) ? m.slice(0, 3).map(Number) : null;
  }
  function luminance(c) {
    var l = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  }
  // Cards need a solid idea of what is behind them, and a theme's page colour isn't available in CSS.
  function setFace(el) {
    var set = function (k, v) { el.style.setProperty(k, v); };
    var ink = rgbOf(el, "currentColor") || [17, 17, 17], page = null;
    for (var n = el; n && !page; n = n.parentElement) page = rgbOf(el, getComputedStyle(n).backgroundColor);
    if (!page || Math.abs(luminance(page) - luminance(ink)) < 0.12) page = luminance(ink) > 0.4 ? [18, 18, 20] : [255, 255, 255];
    set("--bb-page", "rgb(" + page + ")");
    set("--bb-ink-page", "rgb(" + ink + ")");
    var own = el.style.getPropertyValue("--bb-card-bg").trim(), card = own && rgbOf(el, own);
    if (card) set("--bb-on-card", luminance(card) > 0.2 ? "#16130f" : "#fff");
    ["star", "accent"].forEach(function (k) {
      var c = rgbOf(el, "var(--bb-" + k + ")");
      if (c) set("--bb-on-" + k, luminance(c) > 0.2 ? "#16130f" : "#fff");
    });
    el.setAttribute("data-tone", luminance(page) > 0.35 ? "light" : "dark");
  }

  // Photos and plain text take turns, so neither kind bunches up. The first review stays first.
  function takeTurns(list) {
    var has = function (r) { return !!(r.media && r.media.length); };
    var a = list.filter(function (r) { return has(r) === has(list[0]); });
    var b = list.filter(function (r) { return has(r) !== has(list[0]); });
    var out = [], i = 0, j = 0;
    while (out.length < list.length) out.push(i * b.length <= j * a.length && i < a.length ? a[i++] : b[j++]);
    return out;
  }

  // Headline size as a share of the card's width: short lines shout, long words still fit.
  function typeSize(text) {
    var longest = Math.max.apply(null, text.split(/\s+/).map(function (w) { return w.length; }));
    return Math.max(0.045, Math.min(0.2, 1.5 / Math.max(longest, 7), 0.78 / Math.sqrt(text.length))).toFixed(3);
  }

  function carouselCard(r, i, ctx) {
    var m = (r.media || [])[0], src = m && (m.type === "video" ? m.thumb : m.url + (m.url.indexOf("?") > -1 ? "&" : "?") + "width=640");
    return h("figure", { class: "bb-card bb-card--" + (m ? "photo" : "text") + (r.title ? "" : " bb-card--untitled"), role: "listitem", "data-ink": i % 3, style: "--t:" + typeSize(r.title || r.body) },
      m ? h("button", { type: "button", class: "bb-card__media", "aria-label": t("customer_media"), onclick: function () { lightbox(r.media, 0, r, ctx); } },
        src ? h("img", { src: src, alt: "", loading: "lazy", draggable: "false" }) : h("span", { class: "bb-thumb__play" }, "▶")) : null,
      h("div", { class: "bb-card__main" },
        stars(r.rating),
        r.title ? h("strong", { class: "bb-card__title" }, r.title) : null,
        h("blockquote", { class: "bb-card__body" }, r.body),
        h("button", { type: "button", class: "bb-link bb-card__more", hidden: true, onclick: function () { openDialog(reviewCard(r, ctx), { label: r.author, style: ctx.style, look: ctx.look }); } }, t("read_more")),
        h("figcaption", { class: "bb-card__foot" },
          h("span", { class: "bb-card__who" }, h("span", { class: "bb-card__name" }, r.author), " ", flag(r.country), r.verified ? h("span", { class: "bb-verified" }, icon("check"), h("span", { class: "bb-sr" }, t("verified"))) : null),
          ctx.showProduct && r.productHandle ? h("a", { class: "bb-card__product", href: productUrl(ctx.rootUrl, r.productHandle) }, r.productTitle) : null)));
  }

  function whenIdle(fn) {
    function go() { window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 200); }
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go);
  }
  window.__brainboxCarousel = function (el, data, kit) {
    take(kit);
    var d = el.dataset;
    var mount = el.querySelector(".bb-mount");
    var look = K.lookOf(el), quiet = look === "clean";
    var ctx = { api: d.bbApi || "/apps/brainbox", rootUrl: d.rootUrl || "/", showProduct: d.showProduct !== "false", style: K.styleOf(el), look: look };
    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var rtl = getComputedStyle(el).direction === "rtl";
    setFace(el);
    data.then(function (res) {
      if (!res.reviews || !res.reviews.length) { el.hidden = true; return; }
      var list = quiet ? res.reviews : takeTurns(res.reviews), n = list.length;
      // The first review stands in the middle, so the last ones wrap round to its left.
      var first = quiet ? 0 : Math.min(2, Math.floor((n - 1) / 2));
      if (first) list = list.slice(-first).concat(list.slice(0, -first));
      var cards = list.map(function (r, i) { return carouselCard(r, i, ctx); });
      var track = h("div", { class: "bb-show__track", role: "list", tabindex: "0", "aria-label": (el.querySelector(".bb-title") || {}).textContent || t("carousel_heading") }, cards);
      var stage = h("div", { class: "bb-show" }, quiet ? null : starShape(), track);
      var says = h("div", { class: "bb-sr", role: "status" });

      var show = {
        step: function (dir) {
          var end = track.scrollWidth - track.clientWidth, x = Math.abs(track.scrollLeft), how = still ? "auto" : "smooth";
          if (dir > 0 && x >= end - 4) track.scrollTo({ left: 0, behavior: how });
          else if (dir < 0 && x <= 4) track.scrollTo({ left: rtl ? -end : end, behavior: how });
          else track.scrollBy({ left: dir * (rtl ? -1 : 1) * (cards[0].offsetWidth + 20), behavior: how });
        },
        idle: function () {},
        free: function () {}
      };

      var playing = d.autoplay === "true" && !still && n > 1, held = false, clock;
      function setPlaying(on) {
        playing = on;
        clear(toggle);
        append(toggle, icon(on ? "pause" : "play"));
        toggle.setAttribute("aria-label", t(on ? "carousel_pause" : "carousel_play"));
        show.idle(on && !held);
      }
      function hold(on) { held = on; show.idle(playing && !held); }
      function nav(dir, key) {
        return h("button", { type: "button", class: "bb-show__btn", "aria-label": t(key), onclick: function () { if (playing) setPlaying(false); show.step(dir, true); } }, icon((key === "next") !== rtl ? "next" : "prev"));
      }
      var toggle = h("button", { type: "button", class: "bb-show__btn", onclick: function () { setPlaying(!playing); } });

      var s = res.summary;
      clear(mount);
      append(mount, [
        s && s.count ? h("div", { class: "bb-carousel__summary" }, stars(s.average), " ", h("span", null, s.average.toFixed(1) + " · " + plural("reviews", s.count))) : null,
        stage,
        n > 1 ? h("div", { class: "bb-show__bar" }, nav(-1, "previous"), playing ? toggle : null, nav(1, "next")) : null,
        says
      ]);
      if (playing) setPlaying(true);
      // On phones the stage runs to both edges of the screen, whatever margin the theme sets.
      function bleed() {
        var b = mount.getBoundingClientRect(), wide = document.documentElement.clientWidth, on = !quiet && wide <= 600;
        stage.style.marginLeft = on ? -b.left + "px" : ""; stage.style.marginRight = on ? b.right - wide + "px" : "";
      }
      bleed(); window.addEventListener("resize", bleed);
      if (first) {
        var a = track.getBoundingClientRect(), b = cards[first].getBoundingClientRect();
        track.scrollLeft += b.left + b.width / 2 - a.left - a.width / 2;
      }
      cards.forEach(function (c) {
        var body = c.querySelector(".bb-card__body");
        if (body.scrollHeight <= body.clientHeight + 4) return;
        c.querySelector(".bb-card__more").hidden = false;
        // Whole lines only, whatever font size the theme uses.
        var line = parseFloat(getComputedStyle(body).lineHeight), fit = Math.max(1, Math.floor((body.clientHeight + 2) / line));
        body.style.webkitLineClamp = fit; body.style.maxHeight = fit * line + "px";
      });
      seal(el, res.config);

      if (playing) {
        clock = setInterval(function () {
          var r = stage.getBoundingClientRect();
          if (!document.contains(el)) clearInterval(clock);
          else if (playing && !held && !document.hidden && r.bottom > 0 && r.top < window.innerHeight) show.step(1);
        }, 5500);
        stage.addEventListener("mouseenter", function () { hold(true); });
        stage.addEventListener("mouseleave", function () { hold(false); });
        stage.addEventListener("focusin", function () { hold(true); });
        stage.addEventListener("focusout", function () { hold(false); });
        track.addEventListener("pointerdown", function () { setPlaying(false); });
      }
      document.addEventListener("shopify:section:unload", function (e) { if (e.target.contains(el)) { clearInterval(clock); show.free(); } });

      if (!quiet && d.arrangement !== "row" && d.bbShow) whenIdle(function () {
        K.load(d.bbShow, function () {
          show = window.__brainboxShow({
            root: el, stage: stage, track: track, cards: cards, first: first, look: look, rtl: rtl, still: still,
            // Only a shopper's own move is read out, never the automatic ones.
            onFront: function (i, own) { if (own) says.textContent = list[i].author + ": " + (list[i].title || list[i].body); },
            onGrab: function () { if (playing) setPlaying(false); }
          });
          show.idle(playing && !held);
        });
      });
    }).catch(function (e) { el.hidden = true; if (window.console) console.error("[BrainBox]", e); });
  };
})();
