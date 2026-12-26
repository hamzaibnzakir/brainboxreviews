/* BrainBox Reviews storefront widgets. No dependencies. */
(function () {
  "use strict";
  if (window.__brainbox) {
    window.__brainbox.scan();
    return;
  }

  // ------------------------------------------------------------------ helpers
  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) {
      for (var k in props) {
        var v = props[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
        else if (k === "style") el.setAttribute("style", v);
        else el.setAttribute(k, v === true ? "" : v);
      }
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) return child.forEach(function (c) { append(el, c); });
    el.appendChild(typeof child === "string" || typeof child === "number" ? document.createTextNode(String(child)) : child);
  }
  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  var STRINGS = null;
  // Liquid's t filter HTML-escapes translations (It's -> It&#39;s). Every string is set
  // with textContent, so turn the entities back into plain characters.
  var ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&#x27;": "'", "&#039;": "'" };
  function decodeEntities(s) {
    return typeof s === "string" ? s.replace(/&(?:amp|lt|gt|quot|#39|#x27|#039);/g, function (m) { return ENTITIES[m]; }) : s;
  }
  function t(key, vars) {
    if (!STRINGS) {
      var node = document.querySelector("[data-bb-i18n]");
      try { STRINGS = node ? JSON.parse(node.textContent) : {}; } catch (e) { STRINGS = {}; }
    }
    var s = decodeEntities(STRINGS[key] || key);
    if (vars) for (var k in vars) s = s.split("[" + k + "]").join(vars[k]);
    return s;
  }
  function plural(base, count) {
    return t(base + (count === 1 ? "_one" : "_other"), { count: count });
  }

  function api(base, path, params) {
    var qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return fetch(base + path + qs, { headers: { Accept: "application/json" }, credentials: "same-origin" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }
  function post(base, path, body) {
    return fetch(base + path, { method: "POST", body: body, credentials: "same-origin" }).then(function (r) {
      return r.json().catch(function () { return { ok: false }; });
    });
  }

  // One star, 0 to 1 full. The drawing is in the stylesheet (.bb-stars__s) and changes with the look.
  function star(fill) {
    return h("span", { class: "bb-stars__s" + (fill >= 1 ? " is-on" : ""), "aria-hidden": "true", style: fill > 0 && fill < 1 ? "--f:" + Math.round(fill * 100) + "%" : null });
  }
  function stars(rating, size) {
    var value = Math.max(0, Math.min(5, Number(rating) || 0));
    var items = [];
    // Every rating is drawn star by star and only one star can be partly filled, so the number of
    // gold stars can never depend on a theme's font, width or overflow rules.
    for (var i = 0; i < 5; i++) items.push(star(value - i));
    return h("span", { class: "bb-stars" + (size ? " bb-stars--" + size : ""), role: "img", "aria-label": t("stars_label", { rating: Math.round(value * 10) / 10 }) }, items);
  }
  // 4.6 with a star for the decimal point. The text is still "4.6" if the styles don't load.
  function score(average) {
    var p = average.toFixed(1).split(".");
    return h("span", { class: "bb-num", "aria-hidden": "true" }, p[0], h("span", { class: "bb-num__dot" }, "."), p[1]);
  }

  function flag(cc) {
    if (!cc || !/^[A-Z]{2}$/.test(cc)) return null;
    var f = String.fromCodePoint(cc.charCodeAt(0) + 127397, cc.charCodeAt(1) + 127397);
    return h("span", { class: "bb-flag", title: cc, "aria-label": cc }, f);
  }

  var dateFmt;
  function fmtDate(iso) {
    try {
      dateFmt = dateFmt || new Intl.DateTimeFormat(document.documentElement.lang || undefined, { year: "numeric", month: "short", day: "numeric" });
      return dateFmt.format(new Date(iso));
    } catch (e) { return iso.slice(0, 10); }
  }

  function initials(name) {
    return (name || "?").trim().split(/\s+/).map(function (p) { return p[0]; }).join("").slice(0, 2).toUpperCase();
  }

  // Free plan attribution. Shopify App Store rule 5.1.4 allows app branding on a storefront only as
  // a mark of 24x24 px or less, image or text, so the name is for screen readers only.
  var SEAL = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><defs><linearGradient id="bbs~a" x1="3" y1="0" x2="19" y2="22" gradientUnits="userSpaceOnUse"><stop stop-color="#8E80FF"/><stop offset="1" stop-color="#4634B8"/></linearGradient><linearGradient id="bbs~b" x1="3" y1="0" x2="20" y2="23" gradientUnits="userSpaceOnUse"><stop stop-color="#FFE08A"/><stop offset=".45" stop-color="#FFB400"/><stop offset="1" stop-color="#E58A00"/></linearGradient><clipPath id="bbs~c"><path d="M6.2 .7H17.8A5.5 5.5 0 0 1 23.3 6.2V14.8A5.5 5.5 0 0 1 17.8 20.3H10.6L7 23C6.3 23.5 5.4 23.1 5.4 22.2V20.2A5.5 5.5 0 0 1 .7 14.8V6.2A5.5 5.5 0 0 1 6.2 .7z"/></clipPath></defs><g clip-path="url(#bbs~c)"><path d="M0 0h24v24H0z" fill="url(#bbs~a)"/><path d="M0 0h17l-5.6 11L0 16z" fill="#fff" opacity=".22"/><path d="M24 7v17H4l7.4-13z" fill="#1B0F6B" opacity=".3"/></g><path d="M6.2 .7H17.8A5.5 5.5 0 0 1 23.3 6.2V14.8A5.5 5.5 0 0 1 17.8 20.3H10.6L7 23C6.3 23.5 5.4 23.1 5.4 22.2V20.2A5.5 5.5 0 0 1 .7 14.8V6.2A5.5 5.5 0 0 1 6.2 .7z" fill="none" stroke="url(#bbs~b)" stroke-width="1.4"/><path d="M11.4 4.5L13.2 8.4L17.5 8.9L14.3 11.9L15.2 16.1L11.4 14L7.6 16.1L8.5 11.9L5.3 8.9L9.6 8.4z" fill="#fff" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/><circle cx="19.6" cy="4.4" r="2.6" fill="#FFB400" stroke="#fff"/></svg><span class="bb-seal__glint"><span></span></span>';
  var seals = 0;
  // Goes in front of the widget's heading, or into [data-bb-seal] where a widget has no heading.
  function seal(el, cfg) {
    var old = el.querySelector(".bb-seal");
    if (old) old.remove();
    if (!cfg || !cfg.watermark) return;
    var a = h("a", { class: "bb-seal", href: "https://reviews.brainboxecomlab.com/?utm_source=widget", target: "_blank", rel: "noopener", "aria-label": t("powered_by") });
    a.innerHTML = SEAL.replace(/~/g, ++seals);
    var at = el.querySelector("[data-bb-seal]") || el.querySelector(".bb-title") || el;
    at.insertBefore(a, at.firstChild);
  }

  function productUrl(root, handle) {
    var r = (root || "/").replace(/\/?$/, "/");
    return r + "products/" + encodeURIComponent(handle);
  }

  function calm() { return !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function sized(url, w) { return url + (url.indexOf("?") > -1 ? "&" : "?") + "width=" + w; }

  // --------------------------------------------------------- dialog / lightbox
  var topDialog = null;
  function openDialog(content, opts) {
    opts = opts || {};
    var lastFocus = document.activeElement, below = topDialog;
    var closeBtn = h("button", { type: "button", class: "bb-dialog__close", "aria-label": t("close") }, "×");
    var panel = h("div", { class: "bb-dialog__panel" + (opts.wide ? " bb-dialog__panel--wide" : ""), role: "dialog", "aria-modal": "true", "aria-label": opts.label || "" }, closeBtn, content);
    var overlay = h("div", { class: "bb bb-dialog" + (opts.drawer ? " bb-dialog--drawer bb-dialog--" + opts.drawer : "") + (opts.dark ? " bb-dialog--dark" : "") + (opts.cls ? " " + opts.cls : ""), style: opts.style || null, "data-look": opts.look || null }, panel);
    function close() {
      if (topDialog !== overlay) return;
      topDialog = below;
      document.removeEventListener("keydown", onKey);
      if (opts.drawer && !calm()) {
        overlay.classList.add("is-out");
        setTimeout(function () { overlay.remove(); }, 260);
      } else overlay.remove();
      if (!below) document.documentElement.classList.remove("bb-lock");
      if (lastFocus && lastFocus.focus) lastFocus.focus();
      if (opts.onClose) opts.onClose();
    }
    function onKey(e) {
      if (topDialog !== overlay || e.defaultPrevented) return;
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (opts.onKey) opts.onKey(e);
      if (e.key === "Tab") {
        var f = [].filter.call(panel.querySelectorAll("button, a[href], input, select, textarea, video"), function (x) { return !x.disabled && x.getClientRects().length; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
        else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
      }
    }
    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(overlay);
    topDialog = overlay;
    document.documentElement.classList.add("bb-lock");
    if (opts.from && panel.animate && !calm()) {
      var a = opts.from.getBoundingClientRect(), b = panel.getBoundingClientRect(), k = Math.max(0.12, a.width / b.width);
      panel.animate([
        { transformOrigin: "0 0", transform: "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px) scale(" + k + ")", opacity: 0.3 },
        { transformOrigin: "0 0", transform: "none", opacity: 1 }
      ], { duration: 420, easing: "cubic-bezier(.2,.9,.25,1)" });
    }
    setTimeout(function () { ((!opts.drawer && panel.querySelector("input, textarea, button:not(.bb-dialog__close):not(:disabled)")) || closeBtn).focus({ preventScroll: true }); }, 30);
    return { close: close, panel: panel };
  }

  function lightbox(items, index, review, ctx, from) {
    reader(items.map(function (m) { return { m: m, r: review }; }), index || 0, ctx, from);
  }

  // Photo and review side by side. Arrows, keys and swipes go through every slide: { m: media or null, r: review or null }.
  function reader(slides, i, ctx, from) {
    var stage = h("div", { class: "bb-lightbox__stage" });
    var caption = h("div", { class: "bb-lightbox__caption", "aria-live": "polite" });
    var box = h("div", { class: "bb-lightbox" });
    function show(dir) {
      var m = slides[i].m, r = slides[i].r;
      clear(stage);
      clear(caption);
      box.className = "bb-lightbox" + (m ? "" : " is-text") + (r ? "" : " is-photo");
      if (m) stage.appendChild(m.type === "video"
        ? h("video", { src: m.url, poster: m.thumb || null, controls: true, autoplay: true, playsinline: true })
        : h("img", { src: m.url, alt: "" }));
      if (r) append(caption, [
        stars(r.rating),
        r.title ? h("h3", { class: "bb-review__title" }, r.title) : null,
        r.body ? h("p", { class: "bb-lightbox__body" }, r.body) : null,
        reviewAnswers(r, ctx),
        byline(r),
        reply(r)
      ]);
      prev.disabled = i === 0;
      next.disabled = i === slides.length - 1;
      counter.textContent = slides.length > 1 ? (i + 1) + " / " + slides.length : "";
      var after = slides[i + 1];
      if (after && after.m && after.m.type !== "video") new Image().src = after.m.url;
      if (dir && box.animate && !calm()) [stage, caption].forEach(function (el, n) {
        el.animate([{ transform: "translateX(" + dir * (n ? 40 : 90) + "px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, easing: "cubic-bezier(.2,.9,.25,1)" });
      });
    }
    function go(dir) { if (slides[i + dir]) { i += dir; show(dir); } }
    var prev = h("button", { type: "button", class: "bb-lightbox__nav bb-lightbox__prev", "aria-label": t("previous"), onclick: function () { go(-1); } }, "‹");
    var next = h("button", { type: "button", class: "bb-lightbox__nav bb-lightbox__next", "aria-label": t("next"), onclick: function () { go(1); } }, "›");
    var counter = h("div", { class: "bb-lightbox__counter" });
    append(box, [stage, caption, h("div", { class: "bb-lightbox__bar" }, prev, counter, next)]);
    var x0 = null;
    box.addEventListener("touchstart", function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    box.addEventListener("touchend", function (e) {
      var dx = x0 === null ? 0 : e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
    });
    show(0);
    openDialog(box, {
      dark: ctx.look === "clean", wide: true, cls: "bb-dialog--reader", style: ctx.style, look: ctx.look, from: from, label: t("reviews_heading"),
      onKey: function (e) {
        if (e.key === "ArrowLeft") go(-1);
        if (e.key === "ArrowRight") go(1);
      }
    });
  }

  function lum(c) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c), rgb;
    if (m) {
      var hex = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
      rgb = [0, 2, 4].map(function (i) { return parseInt(hex.substr(i, 2), 16); });
    } else rgb = /^rgba?\(/.test(c) ? c.match(/[\d.]+/g).slice(0, 3).map(Number) : null;
    if (!rgb) return null;
    rgb = rgb.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  // Picks black or white text for the accent colour so buttons stay readable on any theme.
  function setOnAccent(el) {
    try {
      var l = lum(getComputedStyle(el).getPropertyValue("--bb-accent").trim());
      if (l !== null) el.style.setProperty("--bb-on-accent", l > 0.45 ? "#111" : "#fff");
    } catch (e) { /* keep default */ }
  }

  // Glass and dialogs need to know what they stand on: the store's own page and text colours.
  function setPage(el) {
    try {
      var fg = getComputedStyle(el).color, page = "", n = el, light = lum(fg) > 0.4;
      for (; n && !page; n = n.parentElement) {
        var c = getComputedStyle(n).backgroundColor;
        if (c !== "transparent" && !/^rgba\(.*, 0(\.\d+)?\)$/.test(c)) page = c;
      }
      var l = page ? lum(page) : null;
      // Text over a photo section: the colour behind it is not the one we found.
      if (l === null || Math.abs(l - lum(fg)) < 0.18) page = light ? "#141414" : "#fff";
      el.style.setProperty("--bb-page", page);
      el.style.setProperty("--bb-fg", fg);
      el.setAttribute("data-tone", light ? "dark" : "light");
    } catch (e) { /* keep default */ }
  }

  // The look (glass, paper, poster, clean) is a data attribute, so CSS does the work.
  function lookOf(el) { return el.getAttribute("data-look") || "clean"; }

  function styleOf(el) {
    return ["--bb-star", "--bb-accent", "--bb-radius", "--bb-on-accent", "--bb-page", "--bb-fg"].map(function (v) {
      var val = el.style.getPropertyValue(v);
      return val ? v + ":" + val : "";
    }).filter(Boolean).join(";");
  }

  // ------------------------------------------------- custom review questions
  function answerText(q, v) {
    if (q.type !== "scale") return String(v);
    var n = Number(v);
    return n <= 2 ? q.low : n >= 4 ? q.high : t("q_middle");
  }

  function reviewAnswers(r, ctx) {
    var qs = ctx.questions || [];
    var a = r.answers || {};
    var items = qs.filter(function (q) { return a[q.id] != null && a[q.id] !== ""; });
    if (!items.length) return null;
    return h("dl", { class: "bb-review__answers" }, items.map(function (q) {
      return h("div", null, h("dt", null, q.label), h("dd", null, answerText(q, a[q.id])));
    }));
  }

  // Store-wide answer summary: a marker on a low...high track for scales, top share for choices.
  function answersSummary(list) {
    if (!list || !list.length) return null;
    return h("div", { class: "bb-answers" }, list.map(function (s) {
      if (s.type === "scale") {
        var pos = ((s.average - 1) / 4) * 100;
        return h("div", { class: "bb-answer" },
          h("div", { class: "bb-answer__label" }, s.label),
          h("div", { class: "bb-answer__track", role: "img", "aria-label": s.label + ": " + s.average.toFixed(1) + "/5 (" + s.low + " – " + s.high + ")" },
            h("span", { class: "bb-answer__dot", style: "left:" + pos.toFixed(1) + "%" })),
          h("div", { class: "bb-answer__ends", "aria-hidden": "true" }, h("span", null, s.low), h("span", null, s.high)));
      }
      var keys = Object.keys(s.counts).filter(function (k) { return s.counts[k] > 0; })
        .sort(function (x, y) { return s.counts[y] - s.counts[x]; }).slice(0, 4);
      return h("div", { class: "bb-answer" },
        h("div", { class: "bb-answer__label" }, s.label),
        h("ul", { class: "bb-answer__choices" }, keys.map(function (k) {
          var pct = Math.round((s.counts[k] / s.count) * 100);
          return h("li", null, h("span", null, k), h("span", { class: "bb-answer__bar" }, h("span", { style: "width:" + pct + "%" })), h("span", { class: "bb-muted" }, pct + "%"));
        })));
    }));
  }

  // "Customers say": AI summary of the reviews (Pro), always labelled as AI-generated.
  function insightBox(ins) {
    if (!ins || !ins.summary) return null;
    return h("section", { class: "bb-insight", "aria-label": t("customers_say") },
      h("div", { class: "bb-insight__head" }, icon("spark", "bb-insight__icon", 24), h("h3", null, t("customers_say"))),
      h("p", { class: "bb-insight__text" }, ins.summary),
      ins.highlights && ins.highlights.length ? h("ul", { class: "bb-insight__tags" }, ins.highlights.map(function (x) { return h("li", null, x); })) : null,
      h("p", { class: "bb-insight__note" }, t("ai_note")));
  }

  // ------------------------------------------------------------ review form
  // Lives in its own files (bb-write.js, bb-write.css), fetched when a shopper first goes to write.
  var writeReady;
  function loadWrite() {
    if (writeReady) return writeReady;
    var at = document.querySelector("[data-bb-write]");
    function get(tag, props) {
      return new Promise(function (ok, no) {
        var el = h(tag, props);
        el.onload = ok;
        el.onerror = function () { el.remove(); no(); };
        document.head.appendChild(el);
      });
    }
    writeReady = Promise.all([
      get("script", { src: at.getAttribute("data-bb-write") }),
      get("link", { rel: "stylesheet", href: at.getAttribute("data-bb-write-css") })
    ]);
    writeReady.catch(function () { writeReady = null; });
    return writeReady;
  }

  function reviewForm(ctx, cfg, onDone) {
    // Closing and reopening the form keeps what was typed.
    if (ctx.form && ctx.form.querySelector("form")) return ctx.form;
    var host = ctx.form = h("div", { class: "bb-write", "aria-busy": "true" });
    loadWrite().then(function () {
      host.removeAttribute("aria-busy");
      window.__bbWrite(host, {
        look: ctx.look, api: ctx.api, productId: ctx.productId, productTitle: ctx.productTitle, productHandle: ctx.productHandle,
        locale: ctx.locale, name: ctx.customerName, email: ctx.customerEmail, wall: ctx.wall,
        questions: cfg && cfg.questions, reward: cfg && cfg.reward, onDone: onDone
      });
    }, function () {
      ctx.form = null;
      host.appendChild(h("p", { class: "bb-error" }, t("error")));
    });
    return host;
  }

  // --------------------------------------------------------------- reviews
  // Soft, readable avatar colours picked from the reviewer's name.
  var AVATAR_HUES = [152, 200, 28, 262, 340, 176, 44, 220];
  function avatarStyle(name) {
    var n = 0, str = name || "?";
    for (var i = 0; i < str.length; i++) n = (n * 31 + str.charCodeAt(i)) >>> 0;
    var hue = AVATAR_HUES[n % AVATAR_HUES.length];
    return "background:hsl(" + hue + " 55% 92%);color:hsl(" + hue + " 45% 28%)";
  }

  var ICONS = {
    thumb: '<path d="M6 9v8H3V9h3Zm2 8V9l3.6-6.2a1.4 1.4 0 0 1 2.6.9L13.5 8H17a1.5 1.5 0 0 1 1.5 1.8l-1.3 6A1.5 1.5 0 0 1 15.7 17H8Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    check: '<path d="M10 1.5 12.2 3l2.7-.1.9 2.5 2.2 1.6-.8 2.6.8 2.6-2.2 1.6-.9 2.5-2.7-.1L10 18.5 7.8 17l-2.7.1-.9-2.5L2 13l.8-2.6L2 7.8l2.2-1.6.9-2.5 2.7.1L10 1.5Z" fill="currentColor"/><path d="m6.6 10.2 2.2 2.2 4.6-4.8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    like: '<path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.4h2c.7-1.2 2.2-2.4 4.3-2.4 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21Z" fill="currentColor"/>',
    spark: '<path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9L12 2.5Z" fill="currentColor"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8L19 15Z" fill="currentColor" opacity=".6"/>'
  };
  function icon(name, cls, box) {
    var el = h("span", { class: "bb-ico" + (cls ? " " + cls : ""), "aria-hidden": "true" });
    el.innerHTML = '<svg viewBox="0 0 ' + (box || 20) + ' ' + (box || 20) + '" width="1em" height="1em">' + ICONS[name] + "</svg>";
    return el;
  }

  var CLAMP = 320;
  function reviewBody(text, open) {
    if (text.length <= CLAMP + 40) return h("p", { class: "bb-review__body" }, text);
    var short = text.slice(0, CLAMP).replace(/\s+\S*$/, "") + "…";
    var p = h("p", { class: "bb-review__body" }, short), on = false;
    var btn = h("button", { type: "button", class: "bb-review__more", "aria-expanded": open ? null : "false", onclick: function () {
      if (open) return open(btn);
      on = !on;
      p.textContent = on ? text : short;
      btn.textContent = on ? t("read_less") : t("read_more");
      btn.setAttribute("aria-expanded", String(on));
    } }, t("read_more"));
    return [p, btn];
  }

  function byline(r) {
    var cc = flag(r.country);
    return h("div", { class: "bb-review__who" },
      h("span", { class: "bb-review__name" }, r.author, cc ? " " : "", cc),
      r.verified ? h("span", { class: "bb-verified" }, icon("check"), t("verified")) : null);
  }
  function reply(r) {
    return r.reply ? h("div", { class: "bb-reply" },
      h("div", { class: "bb-reply__head" }, h("span", { class: "bb-reply__dot", "aria-hidden": "true" }), t("store_reply")),
      h("p", null, r.reply)) : null;
  }

  function thumb(m, w, cls, label, onclick, extra) {
    return h("button", { type: "button", class: "bb-thumb" + (cls ? " " + cls : "") + (m.type === "video" ? " bb-thumb--video" : ""), "aria-label": label, onclick: onclick },
      m.type === "video" && !m.thumb ? h("span", { class: "bb-thumb__play" }, "▶") : h("img", { src: m.type === "video" ? m.thumb : sized(m.url, w), alt: "", loading: "lazy" }),
      extra);
  }

  // Opens a review with its photo. In a list, the arrows go on through every review loaded so far.
  function openReview(r, m, ctx, from) {
    var slides = [], at = 0;
    (ctx.list || [r]).forEach(function (x) {
      (x.media && x.media.length ? x.media : [null]).forEach(function (y) {
        if (x === r && (!m || y === m)) { at = slides.length; if (!m) m = y || {}; }
        slides.push({ m: y, r: x });
      });
    });
    reader(slides, at, ctx, from);
  }

  function reviewCard(r, ctx) {
    var media = r.media || [], clean = ctx.look === "clean", len = (r.body || "").length;
    var shown = clean ? 4 : 3;
    var thumbs = media.length ? h("div", { class: "bb-review__media" }, media.slice(0, shown).map(function (m, idx) {
      var extra = idx === shown - 1 && media.length > shown ? h("span", { class: "bb-thumb__more" }, "+" + (media.length - shown)) : null;
      return thumb(m, clean || idx ? 240 : 720, "", t("customer_media") + ", " + r.author + ", " + (idx + 1), function (e) { openReview(r, m, ctx, e.currentTarget); }, extra);
    })) : null;

    var helpfulCount = h("span", { class: "bb-helpful__n" }, r.helpful ? String(r.helpful) : "");
    var helpful = h("button", { type: "button", class: "bb-helpful", onclick: function () {
      var fd = new FormData(); fd.append("review_id", r.id);
      helpful.disabled = true;
      helpful.classList.add("is-on");
      helpfulCount.textContent = String((r.helpful || 0) + 1);
      post(ctx.api, "/helpful", fd);
    } },
      icon("thumb"), t("helpful"), helpfulCount);

    var top = h("div", { class: "bb-review__top" }, stars(r.rating, "sm"), h("time", { class: "bb-review__date", datetime: r.createdAt }, fmtDate(r.createdAt)));
    var text = [
      ctx.showProduct && r.productHandle ? h("a", { class: "bb-review__product", href: productUrl(ctx.rootUrl, r.productHandle) }, r.productTitle) : null,
      r.title ? h("h3", { class: "bb-review__title" }, r.title) : null,
      r.body ? reviewBody(r.body, clean ? null : function (btn) { openReview(r, null, ctx, btn.closest(".bb-review")); }) : null,
      reviewAnswers(r, ctx)
    ];
    var foot = h("footer", { class: "bb-review__foot" },
      h("div", { class: "bb-review__author" }, clean ? h("span", { class: "bb-avatar", "aria-hidden": "true", style: avatarStyle(r.author) }, initials(r.author)) : null, byline(r)),
      helpful);
    return h("article", {
      class: "bb-review" + (r.featured ? " bb-review--featured" : "") + (media.length ? " bb-review--media" : ""),
      "data-len": len < 70 ? "s" : len < 170 ? "m" : "l",
      style: "--tilt:" + tilt(r.id + r.author)
    }, clean ? [top, text, thumbs, reply(r), foot] : [thumbs, h("div", { class: "bb-review__sheet" }, top, text, foot), reply(r)]);
  }

  // The same review always lies at the same angle: -1 to 1, scaled in CSS.
  function tilt(key) {
    var n = 7;
    for (var i = 0; i < key.length; i++) n = (n * 31 + key.charCodeAt(i)) >>> 0;
    return ((n % 200) / 100 - 1).toFixed(2);
  }

  // Five equal buttons, one per star rating, whatever the look draws in them: a 1-star review is
  // as easy to reach as a 5-star one.
  function ratingButtons(s, look, pick) {
    var max = Math.max.apply(null, [1, 2, 3, 4, 5].map(function (n) { return s.distribution[n] || 0; })) || 1;
    return (look === "glass" ? [1, 2, 3, 4, 5] : [5, 4, 3, 2, 1]).map(function (n) {
      var c = s.distribution[n] || 0, sheets = [];
      if (look === "paper") for (var i = c ? Math.round(1 + 7 * Math.pow(c / max, 0.7)) : 0; i > 0; i--) sheets.unshift(h("i", { style: "--i:" + (i - 1) + ";--tilt:" + tilt(n + "s" + i) }));
      return h("button", { type: "button", class: "bb-rate__b", "data-n": n, "aria-pressed": "false", "aria-label": t("stars_label", { rating: n }) + ", " + plural("reviews", c), style: "--p:" + (c / s.count).toFixed(3) + ";--n:" + sheets.length, onclick: function () { pick(n); } },
        look === "paper" ? h("span", { class: "bb-pile" }, sheets) : null,
        h("span", { class: "bb-rate__n" }, String(n), h("span", { class: "bb-rate__star" }, star(1))),
        h("span", { class: "bb-rate__c" }, String(c)));
    });
  }

  // Bends what lies under the rim of a glass slab. Only Chromium can do this to a backdrop; the
  // others keep the clear rim from the style sheet.
  function bend(el) {
    if (!navigator.userAgentData || !window.matchMedia("(pointer: fine)").matches) return;
    if (!document.getElementById("bb-bend")) {
      var box = h("div", { "aria-hidden": "true", style: "position:absolute;width:0;height:0;overflow:hidden" });
      var ramp = "<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><linearGradient id='x'><stop stop-color='#f00'/><stop offset='1' stop-color='#000'/></linearGradient><linearGradient id='y' x2='0' y2='1'><stop stop-color='#0f0'/><stop offset='1' stop-color='#000'/></linearGradient><rect width='64' height='64' fill='url(#x)'/><rect width='64' height='64' fill='url(#y)' style='mix-blend-mode:screen'/></svg>";
      box.innerHTML = '<svg><filter id="bb-bend" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feImage href="data:image/svg+xml,' + encodeURIComponent(ramp) + '" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="90" xChannelSelector="R" yChannelSelector="G"/></filter></svg>';
      document.body.appendChild(box);
    }
    el.classList.add("can-bend");
  }

  function watch(el, share, fn) {
    if (!window.IntersectionObserver) return fn(true);
    new IntersectionObserver(function (es, me) { fn(es[es.length - 1].isIntersecting, me); }, { threshold: share }).observe(el);
  }

  // Glass look: five globes blown from one piece of glass, one per star rating. They are always the same
  // size, so the object holds its shape whatever the ratings are; the liquid in each is its share of the
  // reviews, by volume. Drawn without filters, and the same glass is in snippets/bb-summary.liquid.
  var uid = 0;
  var GLASS = "M91.07-20.7a10 10 0 0 0 17.86 0a46 46 0 0 1 82.14 0a10 10 0 0 0 17.86 0a46 46 0 0 1 82.14 0a10 10 0 0 0 17.86 0a46 46 0 0 1 82.14 0a10 10 0 0 0 17.86 0a46 46 0 1 1 0 41.4a10 10 0 0 0-17.86 0a46 46 0 0 1-82.14 0a10 10 0 0 0-17.86 0a46 46 0 0 1-82.14 0a10 10 0 0 0-17.86 0a46 46 0 0 1-82.14 0a10 10 0 0 0-17.86 0a46 46 0 1 1 0-41.4z";
  function globes(s) {
    var id = "bbv" + (++uid), R = 40.5, raf, waiting = !calm();
    var c = [1, 2, 3, 4, 5].map(function (n) { return s.distribution[n] || 0; });
    function url(x) { return ' fill="url(#' + id + x + ')"'; }
    function each(html) { return c.map(function (v, k) { return '<g transform="translate(' + (50 + k * 100) + ')">' + html + "</g>"; }).join(""); }
    function radial(x, at, stops) { return '<radialGradient id="' + id + x + '"' + at + ">" + stops + "</radialGradient>"; }
    function stop(cls, at) { return '<stop class="' + cls + '" offset="' + at + '"/>'; }
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 -54 500 128");
    svg.setAttribute("class", "bb-globes");
    svg.setAttribute("aria-hidden", "true");
    var user = ' gradientUnits="userSpaceOnUse"';
    // Fixed markup, nothing from the store or from shoppers in it.
    svg.innerHTML = "<defs>" + radial("g", ' fx=".42" fy=".36"', stop("g0", 0.62) + stop("g1", 0.87) + stop("g2", 0.97) + stop("g1", 1))
      + '<linearGradient id="' + id + 'l"' + user + ' x2="0" y1="-40" y2="40">' + stop("v1", 0) + stop("v2", 0.5) + stop("v3", 1) + "</linearGradient>"
      + radial("d", user + ' cx="0" cy="0" r="41"', stop("d0", 0.66) + stop("d1", 1)) + radial("w", user + ' cx="5" cy="21" r="27"', stop("w1", 0) + stop("w0", 1))
      + radial("s", "", stop("s1", 0) + stop("s0", 1)) + radial("c", "", stop("c1", 0) + stop("c0", 1)) + "</defs>"
      + each('<ellipse cy="53" rx="46" ry="9"' + url("s") + '/><ellipse class="v-caustic" cx="5" cy="56" rx="40" ry="15"' + url("c") + "/>")
      + '<path class="v-body" d="' + GLASS + '"/>'
      + each("<circle r=\"46\"" + url("g") + '/><g class="v-liquid"><path' + url("l") + "/><path" + url("d") + "/><path" + url("w") + '/><ellipse class="v-top"/></g><circle class="v-wall" r="' + R + '"/>')
      + '<path class="v-edge" d="' + GLASS + '"/>'
      + each('<path class="v-spec" d="M-34-11A36 36 0 0 1 8-35A52 52 0 0 0-34-11z"/><path class="v-kick" d="M10 37.500A39 39 0 0 0 37 12"/>');
    var liquid = [].slice.call(svg.querySelectorAll(".v-liquid")), caustic = svg.querySelectorAll(".v-caustic");
    // How high liquid stands in a globe that is filled to this share of its volume. Even one review leaves a puddle.
    function level(v) {
      var a = 0, b = 1, m;
      if (!v) return 0;
      for (var i = 0; i < 16; i++) { m = (a + b) / 2; if (m * m * (3 - 2 * m) < v) a = m; else b = m; }
      return Math.min(0.93, Math.max(0.09, a));
    }
    function draw(at, slosh) {
      at.forEach(function (v, k) {
        var y = R - 2 * R * v, x = Math.sqrt(Math.max(0, R * R - y * y)), top = liquid[k].lastChild;
        var d = "M" + -x + " " + y + "A" + R + " " + R + " 0 " + (v > 0.5 ? 1 : 0) + " 0 " + x + " " + y + "A" + x + " " + x * 0.17 + " 0 0 0 " + -x + " " + y + "z";
        [0, 1, 2].forEach(function (i) { liquid[k].childNodes[i].setAttribute("d", d); });
        top.setAttribute("cy", y); top.setAttribute("rx", x); top.setAttribute("ry", x * 0.17);
        liquid[k].setAttribute("transform", "rotate(" + (slosh || 0) + ")");
        liquid[k].style.display = v > 0.004 ? "" : "none";
        caustic[k].style.opacity = Math.min(1, v * 8) * (0.3 + v * 0.7);
      });
    }
    var now = [0, 0, 0, 0, 0];
    function to(n) {
      var from = now, t0, goal = c.map(function (v, k) { return n ? (v && n === k + 1 ? 0.93 : 0) : level(v / s.count); });
      cancelAnimationFrame(raf);
      if (calm()) return draw(now = goal);
      raf = requestAnimationFrame(function step(ts) {
        t0 = t0 || ts;
        var u = Math.min(1, (ts - t0) / 1300), e = 1 - Math.pow(1 - Math.min(1, u * 1.5), 3);
        draw(now = goal.map(function (g, k) { return from[k] + (g - from[k]) * e; }), 11 * Math.sin(u * 17) * Math.pow(1 - u, 2));
        if (u < 1) raf = requestAnimationFrame(step);
      });
    }
    draw(now);
    // The liquid is poured when the glass comes into view, not while it is still below the fold.
    if (waiting) watch(svg, 0.4, function (on, me) { if (on && waiting) { waiting = false; to(0); } if (on && me) me.disconnect(); });
    return { el: svg, to: function (n) { if (n) waiting = false; if (!waiting) to(n); } };
  }

  // Masonry: cards keep reading order left to right, each goes into the shortest column.
  function Masonry(el) {
    var cards = [], cols = [], count = 0;
    function columnsFor(w) { return w >= 900 ? 3 : w >= 560 ? 2 : 1; }
    function shortest() {
      var best = cols[0];
      for (var i = 1; i < cols.length; i++) if (cols[i].offsetHeight < best.offsetHeight - 1) best = cols[i];
      return best;
    }
    function layout() {
      var n = columnsFor(el.clientWidth || window.innerWidth);
      if (n === count && cols.length) return;
      count = n;
      clear(el);
      cols = [];
      for (var i = 0; i < n; i++) { var c = h("div", { class: "bb-masonry__col" }); cols.push(c); el.appendChild(c); }
      cards.forEach(function (card) { shortest().appendChild(card); });
    }
    if (window.ResizeObserver) new ResizeObserver(function () { layout(); }).observe(el);
    else window.addEventListener("resize", layout);
    return {
      add: function (card) { if (!cols.length) layout(); cards.push(card); shortest().appendChild(card); },
      reset: function () { cards = []; count = 0; cols = []; clear(el); },
      el: el
    };
  }

  function ReviewsWidget(el, mode, mountOverride) {
    var d = el.dataset;
    var mount = mountOverride || el.querySelector(".bb-mount");
    el.classList.add("bb-rv");
    if (mountOverride) setPage(el);
    var ctx = {
      api: d.bbApi || "/apps/brainbox",
      productId: d.productId,
      productTitle: d.productTitle,
      productHandle: d.productHandle,
      locale: d.locale,
      customerName: d.customerName,
      customerEmail: d.customerEmail,
      rootUrl: d.rootUrl || "/",
      showProduct: mode !== "product",
      style: styleOf(el),
      look: lookOf(el),
      list: [],
      known: {},
    };
    var clean = ctx.look === "clean";
    if (ctx.look === "glass") bend(el);
    var state = { page: 1, pages: 1, sort: "newest", rating: 0, cfg: null, stale: true };
    var perPage = d.perPage || "";
    var grid = d.layout !== "list";
    var list = h("div", { class: "bb-list" + (grid ? " bb-list--grid" : "") });
    // Poster sets reviews in ruled rows, like a printed page. The other looks use columns.
    var masonry = grid && ctx.look !== "poster" ? Masonry(list) : null;
    var progress = h("span", { class: "bb-more__n", "aria-hidden": "true" });
    var more = h("button", { type: "button", class: "bb-btn bb-more", onclick: function () { if (!busy) load(state.page + 1); } }, h("span", null, t("load_more")), clean ? null : progress);
    var filterNote = h("div", { class: "bb-filter-note", role: "status" });
    var summaryBox = h("div", { class: "bb-summary" });
    var galleryBox = h("div", { class: "bb-gallery" });
    var extrasBox = h("div", { class: "bb-extras" });
    var toolbar = h("div", { class: "bb-toolbar" });
    var formBox = h("div", { class: "bb-form-box bb-form-box--write" });
    var ssr = el.querySelector(".bb-summary--ssr");
    var busy = false, glass = null;

    function params(page) {
      var p = { page: page, sort: state.sort };
      if (perPage) p.per_page = perPage;
      if (state.rating) p.rating = state.rating;
      if (mode === "product") p.product_id = ctx.productId; else p.mode = "all";
      return p;
    }

    // Same markup as snippets/bb-summary.liquid, so nothing moves when this one takes over.
    function renderSummary(s) {
      clear(summaryBox);
      var write = (mode === "product" && d.showForm !== "false") ? h("button", { type: "button", class: "bb-btn bb-btn--primary", onclick: toggleForm }, t("write_review")) : null;
      if (!s.count) {
        summaryBox.className = "bb-summary bb-summary--empty";
        append(summaryBox, h("div", { class: "bb-summary__empty" },
          h("div", { class: "bb-summary__emptystars", "aria-hidden": "true" }, stars(0, "lg")),
          h("p", { class: "bb-empty" }, t("no_reviews")), mode === "product" ? h("p", { class: "bb-muted" }, t("be_first")) : null, write));
        return;
      }
      summaryBox.className = "bb-summary";
      append(summaryBox, h("div", { class: "bb-summary__score" },
        h("span", { class: "bb-summary__avg" }, s.average.toFixed(1), h("small", null, "/5")),
        stars(s.average, "lg"),
        h("span", { class: "bb-summary__count" }, plural("based_on", s.count))));
      if (!clean) {
        glass = ctx.look === "glass" ? globes(s) : null;
        append(summaryBox, [
          h("div", { class: "bb-rate", role: "group", "aria-label": t("reviews_heading") }, glass && glass.el, ratingButtons(s, ctx.look, pick)),
          write ? h("div", { class: "bb-summary__side" }, write) : null]);
        return;
      }
      var bars = h("div", { class: "bb-bars" }, [5, 4, 3, 2, 1].map(function (n) {
        var c = s.distribution[n] || 0;
        return h("button", { type: "button", class: "bb-bar", "data-n": n, "aria-pressed": "false", "aria-label": t("stars_label", { rating: n }) + ", " + plural("reviews", c), onclick: function () { pick(n); } },
          h("span", { class: "bb-bar__label" }, String(n), h("span", { class: "bb-bar__star" }, star(1))),
          h("span", { class: "bb-bar__track" }, h("span", { class: "bb-bar__fill", style: "width:" + Math.round((c / s.count) * 100) + "%" })),
          h("span", { class: "bb-bar__count" }, String(c)));
      }));
      var happy = (s.distribution[5] || 0) + (s.distribution[4] || 0);
      var rec = Math.round((happy / s.count) * 100);
      var R = 22, C = 2 * Math.PI * R;
      var ring = h("span", { class: "bb-ring", "aria-hidden": "true" });
      ring.innerHTML = '<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="' + R + '" class="bb-ring__bg"/><circle cx="26" cy="26" r="' + R + '" class="bb-ring__fg" stroke-dasharray="' + (C * rec / 100).toFixed(1) + ' ' + C.toFixed(1) + '"/></svg>';
      append(ring, icon("like", "bb-ring__icon", 24));
      append(summaryBox, [
        bars,
        h("div", { class: "bb-summary__side" },
          h("div", { class: "bb-summary__rec" }, ring, h("span", null, t("recommend", { percent: rec }))),
          write)
      ]);
    }

    function renderGallery(items) {
      clear(galleryBox);
      if (d.showMedia === "false" || !items || !items.length) return;
      var slides = items.map(function (m) {
        return { m: { type: m.type, url: m.url, thumb: m.thumbnailUrl }, r: ctx.known[m.reviewId] || ctx.known[m.url] || null };
      });
      // Poster prints one big crop and four small ones; the rest open from the last.
      var shown = ctx.look === "poster" ? 5 : slides.length;
      append(galleryBox, [
        h("h3", { class: "bb-subtitle" }, t("customer_media")),
        h("div", { class: "bb-gallery__strip", "data-n": Math.min(shown, slides.length) }, slides.slice(0, shown).map(function (x, i) {
          var extra = clean ? null : i === shown - 1 && slides.length > shown ? h("span", { class: "bb-thumb__more" }, "+" + (slides.length - shown))
            : x.r ? h("span", { class: "bb-thumb__cap" }, stars(x.r.rating, "sm"), h("span", null, x.r.title || x.r.author)) : null;
          var b = thumb(x.m, clean ? 240 : 600, "bb-thumb--lg", t("customer_media") + ", " + (i + 1), function (e) { reader(slides, i, ctx, e.currentTarget); }, extra);
          b.style.setProperty("--tilt", tilt(i + "p"));
          return b;
        }))
      ]);
    }

    var chips = h("div", { class: "bb-chips", role: "group" });
    function renderToolbar() {
      var sel = h("select", { class: "bb-select", "aria-label": t("sort_label"), onchange: function () { state.sort = sel.value; load(1); } },
        ["newest", "highest", "lowest", "media", "helpful"].map(function (k) {
          return h("option", { value: k, selected: state.sort === k }, t("sort_" + k));
        }));
      append(chips, [0, 5, 4, 3, 2, 1].map(function (n) {
        return h("button", { type: "button", class: "bb-chipbtn", "data-n": n, onclick: function () { setRating(n); } },
          n ? [String(n), h("span", { class: "bb-chipbtn__star" }, star(1))] : t("all_ratings"));
      }));
      append(toolbar, [clean ? chips : filterNote, h("label", { class: "bb-sort" }, h("span", null, t("sort_label")), sel)]);
    }

    function pick(n) { setRating(state.rating === n ? 0 : n); }
    function setRating(n) {
      state.rating = n;
      showRating();
      load(1);
    }
    function showRating() {
      var n = state.rating;
      el.querySelectorAll(".bb-rate__b, .bb-bar, .bb-chipbtn").forEach(function (b) {
        var on = Number(b.getAttribute("data-n")) === n;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      el.toggleAttribute("data-filtered", !!n);
      if (glass) glass.to(n);
      clear(filterNote);
      if (n) append(filterNote, [t("filter_showing", { rating: n }), " ", h("button", { type: "button", class: "bb-link", onclick: function () { setRating(0); } }, t("filter_clear"))]);
    }

    function toggleForm() {
      if (formBox.firstChild) { clear(formBox); return; }
      ctx.wall = list;
      formBox.appendChild(reviewForm(ctx, state.cfg, function () { state.stale = true; load(1); }));
      formBox.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
    }

    var turn = 0;
    function load(page) {
      var mine = ++turn;
      busy = true;
      list.setAttribute("aria-busy", "true");
      return api(ctx.api, "/reviews", params(page)).then(function (res) {
        if (mine !== turn) return;
        state.page = res.page;
        state.pages = res.pages;
        state.cfg = res.config;
        ctx.questions = (res.config && res.config.questions) || [];
        if (page === 1) {
          if (masonry) masonry.reset(); else clear(list);
          ctx.list = [];
        }
        res.reviews.forEach(function (r) {
          ctx.list.push(r);
          ctx.known[r.id] = r;
          (r.media || []).forEach(function (m) { ctx.known[m.url] = ctx.known[m.url] || r; });
        });
        if (state.stale) {
          state.stale = false;
          if (ssr) { ssr.remove(); ssr = null; }
          renderSummary(res.summary);
          summaryBox.hidden = false;
          clear(extrasBox);
          append(extrasBox, [insightBox(res.insight), answersSummary(res.answers)]);
          extrasBox.hidden = !extrasBox.firstChild;
          renderGallery(res.gallery);
          showRating();
        }
        res.reviews.forEach(function (r, i) {
          var card = reviewCard(r, ctx);
          card.style.setProperty("--i", i);
          if (masonry) masonry.add(card); else list.appendChild(card);
        });
        if (!res.reviews.length && res.summary.count) list.appendChild(h("p", { class: "bb-empty" }, t("no_reviews")));
        toolbar.hidden = !res.summary.count;
        var total = res.total || ctx.list.length;
        progress.textContent = ctx.list.length + " / " + total;
        more.style.setProperty("--p", (ctx.list.length / (total || 1)).toFixed(3));
        more.hidden = state.page >= state.pages;
        seal(el, res.config);
      }).catch(function () {
        if (mine !== turn) return;
        if (page === 1) { if (masonry) masonry.reset(); clear(list); list.appendChild(h("p", { class: "bb-error" }, t("error"))); }
      }).then(function () {
        if (mine !== turn) return;
        busy = false;
        list.removeAttribute("aria-busy");
      });
    }

    // Fetch the form when the pointer or finger reaches the button, so it is there on click.
    summaryBox.addEventListener("pointerover", function (e) { if (e.target.closest(".bb-btn--primary")) loadWrite().catch(function () {}); });

    watch(el, 0, function (on) { el.classList.toggle("is-seen", on); });
    renderToolbar();
    clear(mount);
    append(mount, [summaryBox, formBox, clean ? extrasBox : galleryBox, clean ? galleryBox : extrasBox, toolbar, clean ? filterNote : null, list, more]);
    // The server already drew the summary: keep it, and hold ours back until there are numbers.
    summaryBox.hidden = true;
    toolbar.hidden = more.hidden = extrasBox.hidden = true;
    return load(1);
  }

  // ------------------------------------------------------------- questions
  function QuestionsWidget(el) {
    var d = el.dataset;
    var api_ = d.bbApi || "/apps/brainbox";
    var mount = el.querySelector(".bb-mount");
    var list = h("div", { class: "bb-qa__list" });
    var formBox = h("div", { class: "bb-form-box" });
    var page = 1;
    var none = h("p", { class: "bb-empty bb-qa__none", hidden: true }, t("no_questions"));
    var more = h("button", { type: "button", class: "bb-btn bb-more", onclick: function () { load(page + 1); } }, t("load_more_questions"));
    var askBtn = h("button", { type: "button", class: "bb-btn bb-btn--primary bb-qa__btn", onclick: ask }, t("ask_question"));

    // The form takes the button's place, so it looks like the blank note or bubble being filled in.
    function ask() {
      clear(formBox);
      askBtn.hidden = true;
      var msg = h("div", { class: "bb-form__msg", role: "status" });
      var submit = h("button", { type: "submit", class: "bb-btn bb-btn--primary" }, t("ask_submit"));
      var form = h("form", { class: "bb-form" },
        h("label", { class: "bb-field" }, h("span", null, t("question_label")), h("textarea", { name: "body", rows: "3", minlength: "5", maxlength: "1000", required: true })),
        h("div", { class: "bb-form__row" },
          h("label", { class: "bb-field" }, h("span", null, t("your_name")), h("input", { type: "text", name: "name", required: true, maxlength: "80", value: d.customerName || null })),
          h("label", { class: "bb-field" }, h("span", null, t("your_email")), h("input", { type: "email", name: "email", maxlength: "200", value: d.customerEmail || null }))),
        h("input", { type: "text", name: "website", class: "bb-hp", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" }),
        h("input", { type: "hidden", name: "product_id", value: d.productId }),
        h("input", { type: "hidden", name: "product_title", value: d.productTitle || "" }),
        h("input", { type: "hidden", name: "product_handle", value: d.productHandle || "" }),
        msg, h("div", { class: "bb-form__actions" }, submit, h("button", { type: "button", class: "bb-btn", onclick: function () { clear(formBox); askBtn.hidden = false; askBtn.focus(); } }, t("cancel"))));
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (!form.reportValidity()) return;
        submit.disabled = true;
        post(api_, "/questions", new FormData(form)).then(function (res) {
          if (!res || !res.ok) throw new Error((res && res.error) || t("error"));
          clear(form);
          form.appendChild(h("p", { class: "bb-thanks", tabindex: "-1" }, t("question_thanks")));
          form.firstChild.focus();
          askBtn.hidden = false;
        }).catch(function (err) { msg.textContent = err.message || t("error"); submit.disabled = false; });
      });
      formBox.appendChild(form);
      form.querySelector("textarea").focus();
    }

    function item(q) {
      var helpful = h("button", { type: "button", class: "bb-helpful", onclick: function () {
        var fd = new FormData(); fd.append("question_id", q.id);
        helpful.disabled = true; helpful.classList.add("is-on"); post(api_, "/helpful", fd);
      } }, icon("thumb"), t("helpful"));
      return h("article", { class: "bb-qa__item" },
        h("div", { class: "bb-qa__q" },
          h("h3", { class: "bb-qa__text" }, q.body),
          h("p", { class: "bb-qa__meta" }, h("strong", null, q.author), " ", h("time", { datetime: q.createdAt }, fmtDate(q.createdAt)))),
        q.answer ? h("div", { class: "bb-qa__a" },
          h("strong", { class: "bb-qa__who" }, t("store_reply")),
          h("p", { class: "bb-qa__reply" }, q.answer)) : null,
        h("div", { class: "bb-qa__foot" }, helpful));
    }

    function load(p) {
      return api(api_, "/questions", { product_id: d.productId, page: p }).then(function (res) {
        if (res.enabled === false) { el.hidden = true; return; }
        page = res.page;
        if (p === 1) clear(list);
        none.hidden = !!res.total;
        res.questions.forEach(function (q) { list.appendChild(item(q)); });
        more.hidden = res.page >= res.pages;
        seal(el, res.config);
      }).catch(function () { list.appendChild(h("p", { class: "bb-error" }, t("error"))); });
    }

    clear(mount);
    append(mount, h("div", { class: "bb-qa" }, h("div", { class: "bb-qa__side" }, none, askBtn, formBox), h("div", { class: "bb-qa__main" }, list, more)));
    more.hidden = true;
    return load(1);
  }

  // --------------------------------------------------------------- carousel
  // Lives in its own files, so pages without a carousel don't pay for it: bb-carousel.js draws the
  // row of cards, bb-show.js puts them in 3D later.
  var KIT = { h: h, append: append, clear: clear, t: t, plural: plural, stars: stars, flag: flag, icon: icon, ICONS: ICONS, seal: seal, lightbox: lightbox, openDialog: openDialog, reviewCard: reviewCard, productUrl: productUrl, styleOf: styleOf, lookOf: lookOf, load: loadScript };
  function loadScript(src, ok, fail) {
    var s = document.querySelector('script[src="' + src + '"]');
    if (s && s.bbDone) return ok();
    if (!s) document.head.appendChild(s = h("script", { src: src, async: true, onload: function () { s.bbDone = true; } }));
    s.addEventListener("load", ok);
    if (fail) s.addEventListener("error", fail);
  }
  function Carousel(el) {
    var d = el.dataset, gone = function () { el.hidden = true; };
    var data = api(d.bbApi || "/apps/brainbox", "/reviews", { mode: "carousel", min_rating: d.minRating || 4, limit: d.limit || 12 });
    data.catch(gone);
    loadScript(d.bbCarousel, function () { window.__brainboxCarousel(el, data, KIT); }, gone);
  }

  // --------------------------------------------------------- floating tab
  function Floating(el) {
    var d = el.dataset;
    var api_ = d.bbApi || "/apps/brainbox";
    var label = d.label || t("floating_tab");
    var side = /-left/.test(el.className) ? "left" : "right";
    var low = /-bottom-/.test(el.className);
    var btn, avg;

    function face() { return [h("span", { class: "bb-floating__score", "aria-hidden": "true" }, lookOf(el) === "poster" ? score(avg) : [star(1), avg.toFixed(1)]), h("span", { class: "bb-floating__label" }, label)]; }

    // Chat bubbles and sticky cart bars live in the same corners. If one is under the tab, sit above it.
    function makeRoom() {
      if (topDialog) return;
      var lift = 0;
      el.style.marginBottom = "";
      for (var tries = 0; tries < 3; tries++) {
        var r = btn.getBoundingClientRect(), top = r.bottom;
        for (var i = 0; i < 15; i++) {
          document.elementsFromPoint(r.left + 2 + (r.width - 4) * (i % 5) / 4, [r.top + 2, r.top + r.height / 2, r.bottom + 10][i % 3]).forEach(function (n) {
            for (; n && n !== document.body; n = n.parentElement) {
              if (el.contains(n) || getComputedStyle(n).position !== "fixed") continue;
              var b = n.getBoundingClientRect();
              if (b.height < window.innerHeight / 2) top = Math.min(top, b.top);
            }
          });
        }
        if (top === r.bottom) return;
        lift += r.bottom - top + 12;
        el.style.marginBottom = lift + "px";
      }
    }

    function open() {
      var host = h("div", { class: "bb-widget", "data-bb-api": api_, "data-root-url": d.rootUrl || "/", "data-per-page": "8", "data-show-media": "true", "data-look": lookOf(el) });
      var mount = h("div", { class: "bb-mount" });
      host.appendChild(h("h2", { class: "bb-title" }, t("all_reviews_heading")));
      host.appendChild(mount);
      var top = btn.getBoundingClientRect().top;
      var dialog = openDialog(host, { drawer: side, label: t("all_reviews_heading"), style: styleOf(el), look: lookOf(el) });
      // The tab stays stuck to the edge of the drawer, so it looks like the tab pulled the drawer out.
      if (!low) dialog.panel.parentNode.appendChild(h("div", { class: "bb-floating bb-floating--" + side + " bb-grip", "data-look": lookOf(el), "aria-hidden": "true", style: "top:" + top + "px", onclick: dialog.close }, h("span", { class: "bb-floating__btn" }, face())));
      ReviewsWidget(host, "all", mount);
    }

    api(api_, "/reviews", { mode: "summary" }).then(function (res) {
      if (!res.summary || !res.summary.count) { el.hidden = true; return; }
      avg = res.summary.average;
      btn = h("button", { type: "button", class: "bb-floating__btn", "aria-haspopup": "dialog", "aria-label": avg.toFixed(1) + " " + label, onclick: open }, face());
      el.appendChild(btn);
      if (!low) return;
      [600, 3000, 8000].forEach(function (ms) { setTimeout(makeRoom, ms); });
      window.addEventListener("resize", makeRoom);
    }).catch(function () { el.hidden = true; });
  }

  // ------------------------------------------------------------ trust badge
  // Store-wide rating, review count and share of verified buyers, e.g. for the footer or cart.
  function TrustBadge(el) {
    var d = el.dataset;
    var mount = el.querySelector(".bb-mount") || el;
    api(d.bbApi || "/apps/brainbox", "/reviews", { mode: "summary" }).then(function (res) {
      var s = res.summary;
      if (!s || !s.count) { el.hidden = true; return; }
      var minRating = Number(d.minRating) || 0;
      if (s.average < minRating) { el.hidden = true; return; }
      clear(mount);
      var badge = h(d.link ? "a" : "div", { class: "bb-trust", href: d.link || null },
        h("span", { class: "bb-trust__score" }, score(s.average)),
        h("span", { class: "bb-trust__body" },
          stars(s.average, "sm"),
          h("span", { class: "bb-trust__count" }, plural("based_on", s.count)),
          d.showVerified !== "false" && s.verifiedPercent > 0 ? h("span", { class: "bb-trust__verified", style: "--v:" + s.verifiedPercent + "%" }, icon("check"), t("trust_verified", { percent: s.verifiedPercent })) : null));
      // The seal is a link of its own, so it sits beside the badge and not inside its link.
      append(mount, h("div", { class: "bb-trust__box", "data-bb-seal": true }, badge));
      seal(el, res.config);
    }).catch(function () { el.hidden = true; });
  }

  // ------------------------------------------------------------------- boot
  var WIDGETS = {
    reviews: function (el) { return ReviewsWidget(el, "product"); },
    all: function (el) { return ReviewsWidget(el, "all"); },
    questions: QuestionsWidget,
    carousel: Carousel,
    floating: Floating,
    trust: TrustBadge,
  };

  function start(el) {
    var fn = WIDGETS[el.getAttribute("data-bb-widget")];
    if (fn) {
      setOnAccent(el);
      setPage(el);
      try { fn(el); } catch (e) { if (window.console) console.error("[BrainBox]", e); }
    }
  }

  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) { io.unobserve(entry.target); start(entry.target); }
    });
  }, { rootMargin: "600px 0px" }) : null;

  function scan(root) {
    (root || document).querySelectorAll("[data-bb-widget]:not([data-bb-ready])").forEach(function (el) {
      el.setAttribute("data-bb-ready", "");
      var kind = el.getAttribute("data-bb-widget");
      // Floating tab starts right away; others load when they come near the viewport.
      if (io && kind !== "floating" && !/#bb-/.test(location.hash)) io.observe(el);
      else start(el);
    });
  }

  window.__brainbox = { scan: scan };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { scan(); });
  else scan();
  // Theme editor: re-init when sections are added or changed.
  document.addEventListener("shopify:section:load", function (e) { scan(e.target); });
})();
