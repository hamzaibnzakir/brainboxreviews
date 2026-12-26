/* BrainBox Reviews: writing a review. Loaded when a shopper first goes to write one, and placed
   inline on the review page that emails link to (app/lib/write-page.ts), where no other asset is
   known. So it depends on nothing: window.__bbWrite(host, options). */
(function () {
  "use strict";

  // Same limits as the server (app/models/reviews.server.ts), checked before anything is uploaded.
  var MAX = 5, MB = 1048576;
  var PHOTOS = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic"];
  var VIDEOS = ["video/mp4", "video/quicktime", "video/webm"];

  function h(tag, props) {
    var el = document.createElement(tag);
    for (var k in props || {}) {
      var v = props[k];
      if (v === null || v === undefined || v === false) continue;
      if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) return child.forEach(function (c) { add(el, c); });
    el.appendChild(typeof child === "object" ? child : document.createTextNode(String(child)));
  }

  var STRINGS = null;
  function t(key, vars) {
    if (!STRINGS) {
      var node = document.querySelector("[data-bb-i18n]");
      try { STRINGS = JSON.parse(node.textContent); } catch (e) { STRINGS = {}; }
    }
    // Liquid's t filter escapes quotes and ampersands; everything here is set as plain text.
    var s = (STRINGS[key] || key).replace(/&#0?39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    for (var k in vars || {}) s = s.split("[" + k + "]").join(vars[k]);
    return s;
  }

  // One star, cut like a stone: ten faces, each shaded by how it faces a light at the top left.
  // The looks decide how much of the shading shows.
  var STAR = (function () {
    var p = [], faces = "", i;
    for (i = 0; i < 10; i++) {
      var r = i % 2 ? 9.4 : 20.5, a = (Math.PI / 5) * i - Math.PI / 2;
      p.push([(24 + r * Math.cos(a)).toFixed(2), (25.6 + r * Math.sin(a)).toFixed(2)]);
    }
    for (i = 0; i < 10; i++) {
      var q = p[(i + 1) % 10], x = q[1] - p[i][1], y = p[i][0] - q[0], s = (x * -0.55 + y * -0.83) / Math.sqrt(x * x + y * y);
      faces += '<path d="M24 25.6L' + p[i] + "L" + q + 'Z" fill="' + (s > 0 ? "#fff" : "#000") + '" opacity="' + Math.abs(s * (s > 0 ? 0.55 : 0.27)).toFixed(2) + '"/>';
    }
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="bb-w-s" d="M' + p.join("L") + 'Z"/><g class="bb-w-f">' + faces + "</g></svg>";
  })();
  function star(cls) {
    var el = h("span", { class: cls, "aria-hidden": "true" });
    el.innerHTML = STAR;
    return el;
  }

  // Glass only: one very large star for the glass to lie on.
  function backdrop() {
    return h("div", { class: "bb-w__light", "aria-hidden": "true" }, star("bb-w__big"));
  }

  // Real refraction at the rim of the glass: a displacement map, neutral in the middle and steep at
  // the edge, drawn to the size of the pane. Only Chromium can apply one to what lies behind an
  // element; everywhere else the frosted fallback in the stylesheet stays.
  var lenses = 0;
  function lens(pane) {
    if (!navigator.userAgentData || !window.ResizeObserver) return;
    var id = "bb-w-lens-" + ++lenses, svg = h("div", { style: "position:absolute;width:0;height:0;overflow:hidden", "aria-hidden": "true" });
    pane.parentNode.insertBefore(svg, pane);
    var was = "";
    new ResizeObserver(function () {
      var w = pane.offsetWidth, x = pane.offsetHeight, r = parseFloat(getComputedStyle(pane).borderTopLeftRadius) || 0, e = 15;
      if (!w || was === w + "x" + x) return;
      was = w + "x" + x;
      var grad = function (n, c, d) { return '<linearGradient id="' + n + '" ' + d + '><stop stop-color="#000"/><stop offset="1" stop-color="' + c + '"/></linearGradient>'; };
      var map = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + x + '"><defs>' + grad("a", "red", 'x1="1" x2="0"') + grad("b", "#00f", 'x1="0" x2="0" y1="1" y2="0"') +
        '</defs><rect width="100%" height="100%"/><rect width="100%" height="100%" rx="' + r + '" fill="url(#a)"/><rect width="100%" height="100%" rx="' + r + '" fill="url(#b)" style="mix-blend-mode:difference"/><rect x="' + e + '" y="' + e + '" width="' + (w - 2 * e) + '" height="' + (x - 2 * e) + '" rx="' + r + '" fill="#808080" style="filter:blur(' + e * 0.6 + 'px)"/></svg>';
      svg.innerHTML = '<svg><filter id="' + id + '" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage href="data:image/svg+xml,' + encodeURIComponent(map) + '" x="0" y="0" width="' + w + '" height="' + x + '" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="110" xChannelSelector="R" yChannelSelector="B" result="d"/><feGaussianBlur in="d" stdDeviation="3"/></filter></svg>';
      pane.style.setProperty("--lens", "url(#" + id + ")");
    }).observe(pane);
  }

  function still() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function later(ms, fn) { setTimeout(fn, still() ? 0 : ms); }

  // 0 (black) to 1 (white). Computed colours come as rgb(...) or, for mixed ones, color(srgb ...).
  function light(css) {
    var m = String(css).match(/[\d.]+/g) || [0, 0, 0], k = /^color/.test(css) ? 1 : 255;
    return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / k;
  }

  function initials(name) {
    return name.trim().split(/\s+/).map(function (p) { return p.charAt(0); }).join("").slice(0, 2).toUpperCase();
  }

  /**
   * o: look, api, productId, productTitle, productHandle, locale, name, email, questions, reward,
   *    and for the page behind an email link: token, preset (stars picked in the email), image, note,
   *    page (true), more ([{ title, url }] still to review).
   *    On a product page: wall (the list a published card flies to), onDone.
   */
  window.__bbWrite = function (host, o) {
    var files = [], rating = 0, busy = false, depth = 0;

    // ------------------------------------------------------------------ stars
    var said = h("span", { class: "bb-w__said" });
    var picks = [1, 2, 3, 4, 5].map(function (n) {
      var input = h("input", { type: "radio", name: "rating", value: n, required: true, "aria-label": t("stars_label", { rating: n }), onchange: function () { rate(n); } });
      return h("label", { class: "bb-w__star", style: "--i:" + (n - 1), onpointerenter: function (e) { if (e.pointerType === "mouse") show(n, rating); } }, input, star("bb-w__gem"));
    });
    var row = h("div", { class: "bb-w__stars", onpointerleave: function () { show(rating, rating); } }, picks);
    function show(n, set) {
      picks.forEach(function (el, i) {
        el.classList.toggle("is-on", i < n);
        el.classList.toggle("is-set", i < set);
      });
      said.textContent = n ? t("stars_label", { rating: n }) : "";
    }
    function rate(n) {
      rating = n;
      say("");
      // Glass: the big star behind the pane rolls along with the choice.
      form.style.setProperty("--roll", (n - 5) * 44 + "px");
      form.style.setProperty("--spin", 14 + (n - 5) * 30 + "deg");
      // Restart the pick animation. It is the same for one star and for five.
      row.classList.remove("is-hit");
      void row.offsetWidth;
      row.classList.add("is-hit");
      show(n, n);
    }

    // ----------------------------------------------------------------- fields
    function field(kind, label, input) {
      return h("label", { class: "bb-w__f bb-w__f--" + kind }, h("span", { class: "bb-w__l" }, label), input);
    }
    // The title wraps like it will on the card. It is still one line of text: Enter goes on to the review.
    var title = h("textarea", { class: "bb-w__in", name: "title", rows: "1", maxlength: "150", enterkeyhint: "next", onkeydown: function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); body.focus(); } } });
    var body = h("textarea", { class: "bb-w__in", name: "body", rows: "3", maxlength: "5000", required: true, placeholder: t("w_hint") });
    var name = h("input", { class: "bb-w__in", type: "text", name: "name", maxlength: "80", required: true, autocomplete: "name", value: o.name || null });
    var face = h("span", { class: "bb-w__face", "aria-hidden": "true" });
    function grow() { this.style.height = "auto"; this.style.height = this.scrollHeight + 1 + "px"; }
    function sign() { face.textContent = initials(name.value); }
    title.addEventListener("input", function () { if (/\n/.test(title.value)) title.value = title.value.replace(/\s*\n\s*/g, " "); });
    title.addEventListener("input", grow);
    body.addEventListener("input", grow);
    name.addEventListener("input", sign);

    // Custom questions (Pro): answers go on the card too, so they are asked on it.
    var questions = o.questions && o.questions.length ? h("div", { class: "bb-w__qs" }, o.questions.map(function (q) {
      var scale = q.type === "scale";
      return h("fieldset", { class: "bb-w__q" + (scale ? " bb-w__q--scale" : "") },
        h("legend", { class: "bb-w__l" }, q.label + " (" + t("optional") + ")"),
        scale && h("span", { class: "bb-w__end", "aria-hidden": "true" }, q.low),
        h("div", { class: "bb-w__pills" }, (scale ? [1, 2, 3, 4, 5] : q.options).map(function (v) {
          var end = scale && (v === 1 ? q.low : v === 5 ? q.high : "");
          return h("label", { class: "bb-w__pill" },
            h("input", { type: "radio", name: "q_" + q.id, value: v, "aria-label": end ? v + ", " + end : null }),
            h("span", null, v));
        })),
        scale && h("span", { class: "bb-w__end", "aria-hidden": "true" }, q.high));
    })) : null;

    // ----------------------------------------------------------------- photos
    var picker = h("input", { type: "file", name: "media", accept: "image/*,video/mp4,video/quicktime,video/webm", multiple: true, onchange: function () { take(picker.files); picker.value = ""; } });
    var prints = h("div", { class: "bb-w__prints" });
    var addTile = h("label", { class: "bb-w__add" }, picker, h("span", { class: "bb-w__plus", "aria-hidden": "true" }), h("span", { class: "bb-w__addl" }, t("add_media")));
    var fileNote = h("p", { class: "bb-w__note", role: "status" });
    prints.appendChild(addTile);

    function take(list) {
      var note = "";
      Array.prototype.forEach.call(list || [], function (f) {
        var video = VIDEOS.indexOf(f.type) > -1, total = files.reduce(function (s, x) { return s + x.size; }, f.size);
        if (!video && PHOTOS.indexOf(f.type) < 0) note = t("w_type", { name: f.name });
        else if (f.size > (video ? 100 : 10) * MB) note = t("w_size", { name: f.name });
        else if (files.length >= MAX) note = t("w_max");
        else if (total > 110 * MB) note = t("w_total");
        else { files.push(f); prints.insertBefore(print(f, video), addTile); }
      });
      full();
      fileNote.textContent = note;
    }
    function print(f, video) {
      var url = URL.createObjectURL(f);
      var pic = video ? h("video", { src: url + "#t=0.1", preload: "metadata", playsinline: true, tabindex: "-1" }) : h("img", { src: url, alt: "" });
      if (video) pic.muted = true;
      var el = h("figure", { class: "bb-w__print" + (video ? " bb-w__print--video" : "") }, pic,
        h("button", { type: "button", class: "bb-w__x", "aria-label": t("w_remove", { name: f.name }), onclick: function () {
          files.splice(files.indexOf(f), 1);
          URL.revokeObjectURL(url);
          el.remove();
          full();
          fileNote.textContent = "";
          picker.focus();
        } }));
      // Some photos (HEIC outside Safari) upload fine but can't be drawn here: show the name instead.
      pic.addEventListener("error", function () { pic.replaceWith(h("span", { class: "bb-w__noimg" }, f.name)); });
      return el;
    }
    function full() {
      prints.setAttribute("data-count", files.length);
      addTile.hidden = files.length >= MAX;
      picker.disabled = files.length >= MAX;
    }

    // ------------------------------------------------------------------- card
    // What is on the card is what other shoppers will see. Everything private sits below it.
    var card = h("div", { class: "bb-w__card" },
      h("div", { class: "bb-w__head" },
        o.image && h("img", { class: "bb-w__product", src: o.image, alt: "" }),
        h("div", null,
          h(o.page ? "h1" : "h3", { class: "bb-w__about" }, o.page ? t("w_review_product", { product: o.productTitle }) : o.productTitle ? t("about_product", { product: o.productTitle }) : t("write_review")),
          o.note && h("p", { class: "bb-w__order" }, o.note))),
      h("fieldset", { class: "bb-w__rate" }, h("legend", { class: "bb-w__l" }, t("your_rating")), row, said),
      h("div", { class: "bb-w__main" }, field("title", t("review_title"), title), field("body", t("review_body"), body), questions),
      h("div", { class: "bb-w__side" }, h("div", { class: "bb-w__photos" }, prints, fileNote)),
      h("div", { class: "bb-w__sign" }, face, field("name", t("your_name"), name)));

    var msg = h("p", { class: "bb-w__msg", role: "status" });
    var go = h("button", { type: "submit", class: "bb-w__go" }, h("span", null, t("submit_review")));
    function say(text) { msg.textContent = text; }
    function hidden(key, value) { return h("input", { type: "hidden", name: key, value: value || "" }); }

    var rewardKey = o.reward && (o.reward.trigger === "video" ? "reward_hint_video" : o.reward.trigger === "media" ? "reward_hint_media" : "reward_hint");
    var form = h("form", { class: "bb-w", "data-look": o.look || "clean", novalidate: true },
      backdrop(),
      rewardKey && h("p", { class: "bb-w__reward" }, t(rewardKey, { amount: o.reward.label })),
      card,
      h("div", { class: "bb-w__off" },
        o.token ? null : field("email", t("your_email"), h("input", { class: "bb-w__in", type: "email", name: "email", maxlength: "200", autocomplete: "email", required: !!o.reward, value: o.email || null })),
        msg, go),
      h("input", { type: "text", name: "website", class: "bb-w__hp", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" }),
      o.token
        ? [hidden("token", o.token), hidden("email", o.email)]
        : [hidden("product_id", o.productId), hidden("product_title", o.productTitle), hidden("product_handle", o.productHandle)],
      hidden("locale", o.locale));

    // Photos can be dropped anywhere on the form. depth: dragenter also fires for every child.
    function carries(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, "Files") > -1; }
    form.addEventListener("dragenter", function (e) { if (carries(e)) { depth++; form.classList.add("is-over"); } });
    form.addEventListener("dragleave", function (e) { if (carries(e) && --depth < 1) { depth = 0; form.classList.remove("is-over"); } });
    form.addEventListener("dragover", function (e) { if (carries(e)) e.preventDefault(); });
    form.addEventListener("drop", function (e) {
      if (!carries(e)) return;
      e.preventDefault();
      depth = 0;
      form.classList.remove("is-over");
      take(e.dataTransfer.files);
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (busy) return;
      if (!rating) {
        say(t("choose_rating"));
        picks[0].firstChild.focus();
        return;
      }
      if (!form.reportValidity()) return;
      busy = go.disabled = true;
      form.classList.add("is-sending");
      go.firstChild.textContent = t("submitting");
      say("");
      var data = new FormData(form);
      data.delete("media");
      files.forEach(function (f) { data.append("media", f, f.name); });
      fetch((o.api || "/apps/brainbox") + "/submit", { method: "POST", body: data, credentials: "same-origin" })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (d && d.ok) done(d); else fail(d && d.error); }, function () { fail(); });
    });
    function fail(text) {
      busy = go.disabled = false;
      form.classList.remove("is-sending");
      go.firstChild.textContent = t("submit_review");
      say(text || t("error"));
      go.focus();
    }

    // -------------------------------------------------------------- thank you
    // The card is finished: it lifts off the form, shrinks to the size it has on the wall and lands
    // next to the thank you. If it is live already, it then travels on into the list below.
    function done(d) {
      var from = card.getBoundingClientRect(), text = body.value.trim();
      var pics = prints.querySelectorAll("img, video");
      var mini = h("div", { class: "bb-w__mini" },
        h("span", { class: "bb-w__ministars", role: "img", "aria-label": t("stars_label", { rating: rating }) }, [1, 2, 3, 4, 5].map(function (n) { return star("bb-w__gem" + (n <= rating ? " is-on" : "")); })),
        title.value.trim() && h("strong", null, title.value.trim()),
        h("p", null, text.length > 150 ? text.slice(0, 150).replace(/\s+\S*$/, "") + "…" : text),
        pics.length ? h("span", { class: "bb-w__minipics" }, Array.prototype.slice.call(pics, 0, 4)) : null,
        h("span", { class: "bb-w__miniby" }, name.value.trim()),
        h("span", { class: "bb-w__mark", "aria-hidden": "true" }, h("b", null, new Date().toLocaleDateString(document.documentElement.lang || undefined, { day: "numeric", month: "short", year: "numeric" }))));
      var head = h(o.page ? "h1" : "h3", { class: "bb-w__thanks", tabindex: "-1" }, t("thanks"));
      var panel = h("div", { class: "bb-w bb-w--done", "data-look": o.look || "clean", "data-tone": form.getAttribute("data-tone") },
        backdrop(),
        h("div", { class: "bb-w__slot" }, mini),
        h("div", { class: "bb-w__words" }, head,
          h("p", null, d.status === "published" ? t("thanks_published") : t("thanks_pending")),
          d.rejectedFiles ? h("p", { class: "bb-w__note" }, t("w_rejected", { count: d.rejectedFiles })) : null,
          d.reward ? h("div", { class: "bb-w__code" }, h("p", null, t("reward_title")), h("code", null, String(d.reward))) : null,
          o.more && o.more.length ? h("div", { class: "bb-w__more" }, h("p", null, t("w_more")), o.more.map(function (m) { return h("a", { href: m.url }, m.title); })) : null));
      form.replaceWith(panel);
      head.focus({ preventScroll: true });
      var top = panel.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.6) panel.scrollIntoView({ block: "center" });
      var to = mini.getBoundingClientRect();
      if (mini.animate && !still()) {
        // Start as large as the card that was just written, without stretching the type.
        var grown = Math.min(from.width / to.width, 2.4);
        mini.animate([
          { transform: "translate(" + (from.left + from.width / 2 - to.left - to.width / 2) + "px," + (Math.max(from.top, -200) - to.top) + "px) scale(" + grown + ")", opacity: 0.2, offset: 0 },
          { opacity: 1, offset: 0.25 },
          { transform: "translateY(-14px) rotate(1.5deg) scale(1.06)", offset: 0.75, easing: "ease-in" },
          { opacity: 1, offset: 1 }
        ], { duration: 900, easing: "cubic-bezier(.3,.7,.2,1)" });
      }
      later(850, function () { panel.classList.add("is-landed"); });
      if (d.status === "published" && o.wall) later(2000, function () { fly(mini, panel, o.wall); });
      else if (o.onDone) o.onDone(d);
    }
    function fly(mini, panel, wall) {
      function arrived() { panel.classList.add("is-gone"); if (o.onDone) o.onDone(); }
      if (!mini.animate || still()) return arrived();
      var a = mini.getBoundingClientRect(), b = wall.getBoundingClientRect();
      mini.animate([
        { opacity: 1 },
        { transform: "translateY(-16px) rotate(-2deg)", offset: 0.2, easing: "ease-in" },
        { opacity: 1, offset: 0.85 },
        { transform: "translate(" + (b.left - a.left) + "px," + Math.min(b.top - a.top, window.innerHeight) + "px)", opacity: 0 }
      ], { duration: 950, fill: "forwards" }).onfinish = arrived;
    }

    // ------------------------------------------------------------------- open
    host.appendChild(form);
    // Glass needs to know whether it lies on a light or a dark page. The text colour tells.
    form.setAttribute("data-tone", light(getComputedStyle(form).color) > 0.55 ? "dark" : "light");
    // Stars that would fade into the accent colour (gold on white, say) get an outline.
    go.style.transition = "none";
    var accent = light(getComputedStyle(go).backgroundColor);
    go.style.color = "var(--star)";
    if (Math.abs(accent - light(getComputedStyle(go).color)) < 0.3) form.setAttribute("data-near", "");
    go.style.color = go.style.transition = "";
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (seen) { form.classList.toggle("is-away", !seen[0].isIntersecting); }).observe(form);
    }
    if (o.look === "glass") lens(card);
    sign();
    full();
    if (o.preset >= 1 && o.preset <= 5) {
      picks[o.preset - 1].firstChild.checked = true;
      rate(o.preset);
    }
    return form;
  };
})();
