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

  function stars(rating, size) {
    var value = Math.max(0, Math.min(5, Number(rating) || 0));
    var pct = value * 20;
    var cls = "bb-stars" + (size ? " bb-stars--" + size : "");
    var label = t("stars_label", { rating: Math.round(value * 10) / 10 });
    // Whole-number ratings (every single review) are drawn star by star, so the number of
    // gold stars can never depend on a theme's width or overflow rules.
    if (value === Math.round(value)) {
      var items = [];
      for (var i = 1; i <= 5; i++) items.push(h("span", { class: "bb-stars__s" + (i <= value ? " is-on" : ""), "aria-hidden": "true" }, "\u2605"));
      return h("span", { class: cls, role: "img", "aria-label": label }, items);
    }
    // Averages such as 3.9 need a partly filled star, so they use a clipped overlay.
    return h("span", { class: cls + " bb-stars--avg", role: "img", "aria-label": label },
      h("span", { class: "bb-stars__base", "aria-hidden": "true" }, "\u2605\u2605\u2605\u2605\u2605"),
      h("span", { class: "bb-stars__fill", "aria-hidden": "true", style: "width:" + pct + "%" }, "\u2605\u2605\u2605\u2605\u2605"));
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

  function watermark(cfg) {
    if (!cfg || !cfg.watermark) return null;
    return h("p", { class: "bb-watermark" },
      h("a", { href: "https://reviews.brainboxecomlab.com/?utm_source=widget", target: "_blank", rel: "noopener" }, t("powered_by")));
  }

  function productUrl(root, handle) {
    var r = (root || "/").replace(/\/?$/, "/");
    return r + "products/" + encodeURIComponent(handle);
  }

  // --------------------------------------------------------- dialog / lightbox
  var lastFocus = null;
  function openDialog(content, opts) {
    opts = opts || {};
    lastFocus = document.activeElement;
    var closeBtn = h("button", { type: "button", class: "bb-dialog__close", "aria-label": t("close") }, "×");
    var panel = h("div", { class: "bb-dialog__panel" + (opts.wide ? " bb-dialog__panel--wide" : ""), role: "dialog", "aria-modal": "true", "aria-label": opts.label || "" }, closeBtn, content);
    var overlay = h("div", { class: "bb bb-dialog" + (opts.drawer ? " bb-dialog--drawer" : "") + (opts.dark ? " bb-dialog--dark" : ""), style: opts.style || null }, panel);
    function close() {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      document.documentElement.classList.remove("bb-lock");
      if (lastFocus && lastFocus.focus) lastFocus.focus();
      if (opts.onClose) opts.onClose();
    }
    function onKey(e) {
      if (e.key === "Escape") close();
      if (opts.onKey) opts.onKey(e);
      if (e.key === "Tab") {
        var f = panel.querySelectorAll("button, a[href], input, select, textarea, video");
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
    document.documentElement.classList.add("bb-lock");
    setTimeout(function () { (panel.querySelector("input, textarea, button:not(.bb-dialog__close)") || closeBtn).focus(); }, 30);
    return { close: close, panel: panel };
  }

  function lightbox(items, index, review, style) {
    var i = index || 0;
    var stage = h("div", { class: "bb-lightbox__stage" });
    var caption = h("div", { class: "bb-lightbox__caption" });
    function show() {
      clear(stage);
      var m = items[i];
      stage.appendChild(m.type === "video"
        ? h("video", { src: m.url, poster: m.thumb || null, controls: true, autoplay: true, playsinline: true })
        : h("img", { src: m.url, alt: "" }));
      clear(caption);
      if (review) {
        append(caption, [stars(review.rating, "sm"), h("strong", null, " " + review.author), review.body ? h("p", null, review.body.length > 280 ? review.body.slice(0, 280) + "…" : review.body) : null]);
      }
      prev.disabled = i === 0;
      next.disabled = i === items.length - 1;
      counter.textContent = items.length > 1 ? (i + 1) + " / " + items.length : "";
    }
    var prev = h("button", { type: "button", class: "bb-lightbox__nav bb-lightbox__prev", "aria-label": t("previous"), onclick: function () { if (i > 0) { i--; show(); } } }, "‹");
    var next = h("button", { type: "button", class: "bb-lightbox__nav bb-lightbox__next", "aria-label": t("next"), onclick: function () { if (i < items.length - 1) { i++; show(); } } }, "›");
    var counter = h("div", { class: "bb-lightbox__counter" });
    openDialog(h("div", { class: "bb-lightbox" }, prev, stage, next, counter, caption), {
      dark: true, wide: true, style: style,
      onKey: function (e) {
        if (e.key === "ArrowLeft") prev.click();
        if (e.key === "ArrowRight") next.click();
      }
    });
    show();
  }

  // Picks black or white text for the accent colour so buttons stay readable on any theme.
  function setOnAccent(el) {
    try {
      var c = getComputedStyle(el).getPropertyValue("--bb-accent").trim();
      var m = /^#?([0-9a-f]{6})$/i.exec(c) || /^#?([0-9a-f]{3})$/i.exec(c);
      if (!m) return;
      var hex = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
      var rgb = [0, 2, 4].map(function (i) {
        var v = parseInt(hex.substr(i, 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      var lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      el.style.setProperty("--bb-on-accent", lum > 0.45 ? "#111" : "#fff");
    } catch (e) { /* keep default */ }
  }

  function styleOf(el) {
    return ["--bb-star", "--bb-accent", "--bb-radius", "--bb-on-accent"].map(function (v) {
      var val = el.style.getPropertyValue(v);
      return val ? v + ":" + val : "";
    }).filter(Boolean).join(";");
  }

  // ------------------------------------------------- custom review questions
  // Scale questions are 1-5 pill pickers labelled low...high; choice questions are pills too.
  function questionInputs(questions) {
    if (!questions || !questions.length) return null;
    return h("div", { class: "bb-qs" }, questions.map(function (q) {
      var values = q.type === "scale" ? [1, 2, 3, 4, 5] : q.options;
      return h("fieldset", { class: "bb-q" },
        h("legend", null, q.label, " ", h("span", { class: "bb-muted" }, "(" + t("optional") + ")")),
        h("div", { class: "bb-q__pills" }, values.map(function (v) {
          return h("label", { class: "bb-q__pill" },
            h("input", { type: "radio", name: "q_" + q.id, value: String(v) }),
            h("span", null, String(v)));
        })),
        q.type === "scale" ? h("div", { class: "bb-q__ends", "aria-hidden": "true" }, h("span", null, q.low), h("span", null, q.high)) : null);
    }));
  }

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
  function reviewForm(ctx, cfg, onDone) {
    var msg = h("div", { class: "bb-form__msg", role: "status" });
    var starInputs = [5, 4, 3, 2, 1].map(function (n) {
      return h("label", { class: "bb-pick__star" },
        h("input", { type: "radio", name: "rating", value: String(n), required: true }),
        h("span", { "aria-hidden": "true" }, "★"),
        h("span", { class: "bb-sr" }, t("stars_label", { rating: n })));
    });
    var reward = null;
    if (cfg && cfg.reward) {
      var key = cfg.reward.trigger === "video" ? "reward_hint_video" : cfg.reward.trigger === "media" ? "reward_hint_media" : "reward_hint";
      reward = h("p", { class: "bb-reward-hint" }, "🎁 " + t(key, { amount: cfg.reward.label }));
    }
    var submit = h("button", { type: "submit", class: "bb-btn bb-btn--primary" }, t("submit_review"));
    var form = h("form", { class: "bb-form", novalidate: true },
      h("h3", { class: "bb-form__title" }, ctx.productTitle ? t("about_product", { product: ctx.productTitle }) : t("write_review")),
      reward,
      h("fieldset", { class: "bb-form__rating" }, h("legend", null, t("your_rating")), h("div", { class: "bb-pick" }, starInputs)),
      h("label", { class: "bb-field" }, h("span", null, t("review_title")), h("input", { type: "text", name: "title", maxlength: "150" })),
      h("label", { class: "bb-field" }, h("span", null, t("review_body")), h("textarea", { name: "body", rows: "4", maxlength: "5000", required: true })),
      questionInputs(cfg && cfg.questions),
      h("div", { class: "bb-form__row" },
        h("label", { class: "bb-field" }, h("span", null, t("your_name")), h("input", { type: "text", name: "name", maxlength: "80", required: true, autocomplete: "name", value: ctx.customerName || null })),
        h("label", { class: "bb-field" }, h("span", null, t("your_email")), h("input", { type: "email", name: "email", maxlength: "200", autocomplete: "email", required: !!(cfg && cfg.reward), value: ctx.customerEmail || null }))),
      h("label", { class: "bb-field" }, h("span", null, t("add_media")), h("input", { type: "file", name: "media", accept: "image/*,video/mp4,video/quicktime,video/webm", multiple: true })),
      h("input", { type: "text", name: "website", class: "bb-hp", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" }),
      h("input", { type: "hidden", name: "product_id", value: ctx.productId }),
      h("input", { type: "hidden", name: "product_title", value: ctx.productTitle || "" }),
      h("input", { type: "hidden", name: "product_handle", value: ctx.productHandle || "" }),
      h("input", { type: "hidden", name: "locale", value: ctx.locale || "" }),
      msg,
      h("div", { class: "bb-form__actions" }, submit));

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.querySelector("input[name=rating]:checked")) { msg.textContent = t("choose_rating"); return; }
      if (!form.reportValidity()) return;
      submit.disabled = true;
      submit.textContent = t("submitting");
      msg.textContent = "";
      post(ctx.api, "/submit", new FormData(form)).then(function (d) {
        if (!d || !d.ok) throw new Error((d && d.error) || t("error"));
        clear(form);
        append(form, [
          h("div", { class: "bb-thanks" },
            h("div", { class: "bb-thanks__icon", "aria-hidden": "true" }, "✓"),
            h("h3", null, t("thanks")),
            h("p", null, d.status === "published" ? t("thanks_published") : t("thanks_pending")),
            d.reward ? h("div", { class: "bb-thanks__reward" }, h("p", null, t("reward_title")), h("code", null, String(d.reward))) : null)
        ]);
        if (onDone) onDone(d);
      }).catch(function (err) {
        msg.textContent = err && err.message ? err.message : t("error");
        submit.disabled = false;
        submit.textContent = t("submit_review");
      });
    });
    return form;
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
  function reviewBody(text) {
    if (text.length <= CLAMP + 40) return h("p", { class: "bb-review__body" }, text);
    var short = text.slice(0, CLAMP).replace(/\s+\S*$/, "") + "…";
    var p = h("p", { class: "bb-review__body" }, short);
    var open = false;
    var btn = h("button", { type: "button", class: "bb-review__more", "aria-expanded": "false", onclick: function () {
      open = !open;
      p.textContent = open ? text : short;
      btn.textContent = open ? t("read_less") : t("read_more");
      btn.setAttribute("aria-expanded", String(open));
    } }, t("read_more"));
    return [p, btn];
  }

  function reviewCard(r, ctx) {
    var media = (r.media || []);
    var thumbs = media.length ? h("div", { class: "bb-review__media" }, media.slice(0, 4).map(function (m, idx) {
      var extra = idx === 3 && media.length > 4 ? h("span", { class: "bb-thumb__more" }, "+" + (media.length - 4)) : null;
      return h("button", { type: "button", class: "bb-thumb" + (m.type === "video" ? " bb-thumb--video" : ""), "aria-label": m.type === "video" ? "Video" : "Photo", onclick: function () { lightbox(media, idx, r, ctx.style); } },
        m.type === "video"
          ? (m.thumb ? h("img", { src: m.thumb, alt: "", loading: "lazy" }) : h("span", { class: "bb-thumb__play" }, "▶"))
          : h("img", { src: m.url + (m.url.indexOf("?") > -1 ? "&" : "?") + "width=240", alt: "", loading: "lazy" }),
        extra);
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

    return h("article", { class: "bb-review" + (r.featured ? " bb-review--featured" : "") + (media.length ? " bb-review--media" : "") },
      h("div", { class: "bb-review__top" },
        stars(r.rating, "sm"),
        h("time", { class: "bb-review__date", datetime: r.createdAt }, fmtDate(r.createdAt))),
      ctx.showProduct && r.productHandle ? h("a", { class: "bb-review__product", href: productUrl(ctx.rootUrl, r.productHandle) }, r.productTitle) : null,
      r.title ? h("h3", { class: "bb-review__title" }, r.title) : null,
      r.body ? reviewBody(r.body) : null,
      reviewAnswers(r, ctx),
      thumbs,
      r.reply ? h("div", { class: "bb-reply" },
        h("div", { class: "bb-reply__head" }, h("span", { class: "bb-reply__dot", "aria-hidden": "true" }), t("store_reply")),
        h("p", null, r.reply)) : null,
      h("footer", { class: "bb-review__foot" },
        h("div", { class: "bb-review__author" },
          h("span", { class: "bb-avatar", "aria-hidden": "true", style: avatarStyle(r.author) }, initials(r.author)),
          h("div", { class: "bb-review__who" },
            h("span", { class: "bb-review__name" }, r.author, flag(r.country) ? " " : "", flag(r.country)),
            r.verified ? h("span", { class: "bb-verified" }, icon("check"), t("verified")) : null)),
        helpful));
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
    };
    var state = { page: 1, pages: 1, sort: "newest", rating: 0, cfg: null };
    var perPage = d.perPage || "";
    var grid = d.layout !== "list";
    var list = h("div", { class: "bb-list" + (grid ? " bb-list--grid" : "") });
    var masonry = grid ? Masonry(list) : null;
    var more = h("button", { type: "button", class: "bb-btn bb-more", onclick: function () { load(state.page + 1); } }, t("load_more"));
    var filterNote = h("div", { class: "bb-filter-note" });
    var summaryBox = h("div", { class: "bb-summary" });
    var galleryBox = h("div", { class: "bb-gallery" });
    var extrasBox = h("div", { class: "bb-extras" });
    var toolbar = h("div", { class: "bb-toolbar" });
    var formBox = h("div", { class: "bb-form-box" });
    var footer = h("div");
    var ssr = el.querySelector(".bb-summary--ssr");

    function params(page) {
      var p = { page: page, sort: state.sort };
      if (perPage) p.per_page = perPage;
      if (state.rating) p.rating = state.rating;
      if (mode === "product") p.product_id = ctx.productId; else p.mode = "all";
      return p;
    }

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
      var bars = h("div", { class: "bb-bars" }, [5, 4, 3, 2, 1].map(function (n) {
        var c = s.distribution[n] || 0;
        var pct = s.count ? Math.round((c / s.count) * 100) : 0;
        return h("button", { type: "button", class: "bb-bar" + (state.rating === n ? " is-active" : ""), "aria-pressed": String(state.rating === n), "aria-label": t("filter_showing", { rating: n }), onclick: function () { setRating(state.rating === n ? 0 : n); } },
          h("span", { class: "bb-bar__label" }, String(n), h("span", { class: "bb-bar__star", "aria-hidden": "true" }, "★")),
          h("span", { class: "bb-bar__track" }, h("span", { class: "bb-bar__fill", style: "width:" + pct + "%" })),
          h("span", { class: "bb-bar__count" }, String(c)));
      }));
      var happy = (s.distribution[5] || 0) + (s.distribution[4] || 0);
      var rec = Math.round((happy / s.count) * 100);
      var R = 22, C = 2 * Math.PI * R;
      var ring = h("span", { class: "bb-ring", "aria-hidden": "true" });
      ring.innerHTML = '<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="' + R + '" class="bb-ring__bg"/><circle cx="26" cy="26" r="' + R + '" class="bb-ring__fg" stroke-dasharray="' + (C * rec / 100).toFixed(1) + ' ' + C.toFixed(1) + '"/></svg>';
      append(ring, icon("like", "bb-ring__icon", 24));
      append(summaryBox, [
        h("div", { class: "bb-summary__score" },
          h("span", { class: "bb-summary__avg" }, s.average.toFixed(1), h("small", null, "/5")),
          stars(s.average, "lg"),
          h("span", { class: "bb-summary__count" }, plural("based_on", s.count))),
        bars,
        h("div", { class: "bb-summary__side" },
          h("div", { class: "bb-summary__rec" }, ring, h("span", null, t("recommend", { percent: rec }))),
          write)
      ]);
    }

    function renderGallery(items) {
      clear(galleryBox);
      if (d.showMedia === "false" || !items || !items.length) return;
      var media = items.map(function (m) { return { type: m.type, url: m.url, thumb: m.thumbnailUrl }; });
      append(galleryBox, [
        h("h3", { class: "bb-subtitle" }, t("customer_media")),
        h("div", { class: "bb-gallery__strip" }, media.map(function (m, i) {
          return h("button", { type: "button", class: "bb-thumb bb-thumb--lg" + (m.type === "video" ? " bb-thumb--video" : ""), onclick: function () { lightbox(media, i, null, ctx.style); } },
            m.type === "video" ? (m.thumb ? h("img", { src: m.thumb, alt: "", loading: "lazy" }) : h("span", { class: "bb-thumb__play" }, "▶"))
              : h("img", { src: m.url + (m.url.indexOf("?") > -1 ? "&" : "?") + "width=240", alt: "", loading: "lazy" }));
        }))
      ]);
    }

    var chips = h("div", { class: "bb-chips", role: "group" });
    function renderChips() {
      clear(chips);
      [0, 5, 4, 3, 2, 1].forEach(function (n) {
        append(chips, h("button", { type: "button", class: "bb-chipbtn" + (state.rating === n ? " is-active" : ""), "aria-pressed": String(state.rating === n), onclick: function () { setRating(n); } },
          n ? [String(n), h("span", { class: "bb-chipbtn__star", "aria-hidden": "true" }, "★")] : t("all_ratings")));
      });
    }
    function renderToolbar() {
      clear(toolbar);
      var sel = h("select", { class: "bb-select", "aria-label": t("sort_label"), onchange: function () { state.sort = sel.value; load(1); } },
        ["newest", "highest", "lowest", "media", "helpful"].map(function (k) {
          return h("option", { value: k, selected: state.sort === k }, t("sort_" + k));
        }));
      renderChips();
      append(toolbar, [chips, h("label", { class: "bb-sort" }, h("span", null, t("sort_label")), sel)]);
    }

    function setRating(n) {
      state.rating = n;
      load(1);
    }

    function toggleForm() {
      if (formBox.firstChild) { clear(formBox); return; }
      formBox.appendChild(reviewForm(ctx, state.cfg, function () {
        setTimeout(function () { load(1); }, 1200);
      }));
      formBox.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function load(page) {
      more.disabled = true;
      return api(ctx.api, "/reviews", params(page)).then(function (res) {
        state.page = res.page;
        state.pages = res.pages;
        state.cfg = res.config;
        ctx.questions = (res.config && res.config.questions) || [];
        if (page === 1) {
          if (ssr) { ssr.remove(); ssr = null; }
          renderSummary(res.summary);
          clear(extrasBox);
          append(extrasBox, [insightBox(res.insight), answersSummary(res.answers)]);
          extrasBox.hidden = !extrasBox.firstChild;
          if (res.gallery) renderGallery(res.gallery);
          if (masonry) masonry.reset(); else clear(list);
          renderChips();
        }
        res.reviews.forEach(function (r) {
          var card = reviewCard(r, ctx);
          if (masonry) masonry.add(card); else list.appendChild(card);
        });
        clear(filterNote);
        if (state.rating) append(filterNote, [t("filter_showing", { rating: state.rating }), " ", h("button", { type: "button", class: "bb-link", onclick: function () { setRating(0); } }, t("filter_clear"))]);
        toolbar.hidden = !res.summary.count;
        more.hidden = state.page >= state.pages;
        more.disabled = false;
        clear(footer);
        append(footer, watermark(res.config));
      }).catch(function () {
        more.disabled = false;
        if (page === 1) { if (masonry) masonry.reset(); clear(list); list.appendChild(h("p", { class: "bb-error" }, t("error"))); }
      });
    }

    renderToolbar();
    clear(mount);
    append(mount, [summaryBox, formBox, extrasBox, galleryBox, toolbar, filterNote, list, more, footer]);
    more.hidden = true;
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
    var more = h("button", { type: "button", class: "bb-btn bb-more", onclick: function () { load(page + 1); } }, t("load_more_questions"));
    var askBtn = h("button", { type: "button", class: "bb-btn bb-btn--primary", onclick: toggle }, t("ask_question"));

    function toggle() {
      if (formBox.firstChild) { clear(formBox); return; }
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
        msg, h("div", { class: "bb-form__actions" }, submit));
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (!form.reportValidity()) return;
        submit.disabled = true;
        post(api_, "/questions", new FormData(form)).then(function (res) {
          if (!res || !res.ok) throw new Error((res && res.error) || t("error"));
          clear(form);
          form.appendChild(h("p", { class: "bb-thanks" }, t("question_thanks")));
        }).catch(function (err) { msg.textContent = err.message || t("error"); submit.disabled = false; });
      });
      formBox.appendChild(form);
    }

    function item(q) {
      var helpful = h("button", { type: "button", class: "bb-helpful", onclick: function () {
        var fd = new FormData(); fd.append("question_id", q.id);
        helpful.disabled = true; helpful.classList.add("is-on"); post(api_, "/helpful", fd);
      } }, icon("thumb"), t("helpful"));
      return h("div", { class: "bb-qa__item" },
        h("p", { class: "bb-qa__q" }, h("span", { class: "bb-qa__mark" }, "Q"), h("span", null, q.body)),
        h("p", { class: "bb-qa__meta" }, q.author + " · " + fmtDate(q.createdAt)),
        q.answer ? h("div", { class: "bb-qa__a" }, h("span", { class: "bb-qa__mark bb-qa__mark--a" }, "A"), h("div", null, h("strong", null, t("store_reply")), h("p", null, q.answer))) : null,
        h("div", { class: "bb-review__foot" }, h("span"), helpful));
    }

    function load(p) {
      return api(api_, "/questions", { product_id: d.productId, page: p }).then(function (res) {
        if (res.enabled === false) { el.hidden = true; return; }
        page = res.page;
        if (p === 1) clear(list);
        if (!res.total && p === 1) list.appendChild(h("p", { class: "bb-empty" }, t("no_questions")));
        res.questions.forEach(function (q) { list.appendChild(item(q)); });
        more.hidden = res.page >= res.pages;
      }).catch(function () { list.appendChild(h("p", { class: "bb-error" }, t("error"))); });
    }

    clear(mount);
    append(mount, [h("div", { class: "bb-qa__top" }, askBtn), formBox, list, more]);
    more.hidden = true;
    return load(1);
  }

  // --------------------------------------------------------------- carousel
  function Carousel(el) {
    var d = el.dataset;
    var mount = el.querySelector(".bb-mount");
    var ctx = { api: d.bbApi || "/apps/brainbox", rootUrl: d.rootUrl || "/", style: styleOf(el) };
    return api(ctx.api, "/reviews", { mode: "carousel", min_rating: d.minRating || 4, limit: d.limit || 12 }).then(function (res) {
      if (!res.reviews || !res.reviews.length) { el.hidden = true; return; }
      var track = h("div", { class: "bb-carousel__track", tabindex: "0" }, res.reviews.map(function (r) {
        var m = (r.media || [])[0];
        return h("figure", { class: "bb-card" },
          m ? h("button", { type: "button", class: "bb-card__media", onclick: function () { lightbox(r.media, 0, r, ctx.style); } },
            h("img", { src: m.type === "video" ? (m.thumb || "") : m.url + (m.url.indexOf("?") > -1 ? "&" : "?") + "width=400", alt: "", loading: "lazy" })) : null,
          stars(r.rating),
          r.title ? h("strong", { class: "bb-card__title" }, r.title) : null,
          h("blockquote", { class: "bb-card__body" }, r.body.length > 220 ? r.body.slice(0, 220) + "…" : r.body),
          h("figcaption", { class: "bb-card__who" }, r.author, " ", flag(r.country), r.verified ? h("span", { class: "bb-verified" }, "✔") : null),
          d.showProduct !== "false" && r.productHandle ? h("a", { class: "bb-card__product", href: productUrl(ctx.rootUrl, r.productHandle) }, r.productTitle) : null);
      }));
      function step(dir) {
        var card = track.querySelector(".bb-card");
        var w = card ? card.getBoundingClientRect().width + 16 : 300;
        var atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
        if (dir > 0 && atEnd) track.scrollTo({ left: 0, behavior: "smooth" });
        else track.scrollBy({ left: dir * w, behavior: "smooth" });
      }
      var s = res.summary;
      clear(mount);
      append(mount, [
        s && s.count ? h("div", { class: "bb-carousel__summary" }, stars(s.average), " ", h("span", null, s.average.toFixed(1) + " · " + plural("reviews", s.count))) : null,
        h("div", { class: "bb-carousel" },
          h("button", { type: "button", class: "bb-carousel__nav", "aria-label": t("previous"), onclick: function () { step(-1); } }, "‹"),
          track,
          h("button", { type: "button", class: "bb-carousel__nav", "aria-label": t("next"), onclick: function () { step(1); } }, "›")),
        watermark(res.config)
      ]);
      if (d.autoplay === "true" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        var timer = setInterval(function () { step(1); }, 5000);
        var stop = function () { clearInterval(timer); };
        track.addEventListener("pointerdown", stop);
        track.addEventListener("focusin", stop);
        el.addEventListener("mouseenter", stop);
      }
    }).catch(function () { el.hidden = true; });
  }

  // --------------------------------------------------------- floating tab
  function Floating(el) {
    var d = el.dataset;
    var api_ = d.bbApi || "/apps/brainbox";
    var btn = h("button", { type: "button", class: "bb-floating__btn" }, "★ " + (d.label || t("floating_tab")));
    el.appendChild(btn);
    api(api_, "/reviews", { mode: "summary" }).then(function (res) {
      if (!res.summary || !res.summary.count) { el.hidden = true; return; }
      btn.textContent = "★ " + res.summary.average.toFixed(1) + " · " + (d.label || t("floating_tab"));
    }).catch(function () { el.hidden = true; });
    btn.addEventListener("click", function () {
      var host = h("div", { class: "bb-widget", "data-bb-api": api_, "data-root-url": d.rootUrl || "/", "data-per-page": "8", "data-show-media": "true" });
      var mount = h("div", { class: "bb-mount" });
      host.appendChild(h("h2", { class: "bb-title" }, t("all_reviews_heading")));
      host.appendChild(mount);
      openDialog(host, { drawer: true, label: t("all_reviews_heading"), style: styleOf(el) });
      ReviewsWidget(host, "all", mount);
    });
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
      var inner = [
        h("span", { class: "bb-trust__score" }, s.average.toFixed(1)),
        h("span", { class: "bb-trust__body" },
          stars(s.average, "sm"),
          h("span", { class: "bb-trust__count" }, plural("based_on", s.count)),
          d.showVerified !== "false" && s.verifiedPercent > 0 ? h("span", { class: "bb-trust__verified" }, icon("check"), t("trust_verified", { percent: s.verifiedPercent })) : null)
      ];
      var badge = d.link ? h("a", { class: "bb-trust", href: d.link }, inner) : h("div", { class: "bb-trust" }, inner);
      append(mount, [badge, watermark(res.config)]);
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
