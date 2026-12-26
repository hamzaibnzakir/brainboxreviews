/* Home page behaviour: the scroll story, the live widget demo and the CSV preview.
   /widget/brainbox.js and .css are the same files the app ships to stores
   (extensions/brainbox-reviews/assets). Here they talk to a small in-page backend. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var still = document.documentElement.classList.contains("still");

  // ------------------------------------------------------------ scroll story
  var story = $("#story"), beats = [].slice.call(document.querySelectorAll(".beat")), rate = [].slice.call(document.querySelectorAll(".rate button")), hero = $("#hero"), queued = false;
  function ease(a, b, v) { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }
  function tell() {
    queued = false;
    var r = story.getBoundingClientRect(), vh = innerHeight;
    if (r.bottom < -50 || r.top > vh) return;
    var v = r.top > 0 ? 1 - r.top / Math.max(1, hero.offsetHeight) : 1 + Math.min(1, -r.top / Math.max(1, story.offsetHeight - vh)) * 4;
    beats.forEach(function (b, i) {
      var d = v - (i + 1), o = 1 - ease(0.24, 0.44, Math.abs(d)), box = b.querySelector(".in");
      b.style.visibility = o > 0.01 ? "visible" : "hidden"; b.style.opacity = o; b.style.pointerEvents = o > 0.6 ? "auto" : "none";
      box.style.transform = "translate3d(0," + (-d * 90).toFixed(1) + "px,0)";
    });
    rate.forEach(function (b, i) { b.classList.toggle("on", v > i + 0.6); b.classList.toggle("now", Math.round(Math.max(1, v)) === i + 1); if (Math.round(Math.max(1, v)) === i + 1) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
  }
  if (!still) {
    var ask = function () { if (!queued) { queued = true; requestAnimationFrame(tell); } };
    addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask); tell();
    rate.forEach(function (b, i) { b.addEventListener("click", function () { scrollTo({ top: story.offsetTop + ((story.offsetHeight - innerHeight) * i) / 4, behavior: "smooth" }); }); });
  }

  // The demo loads while a menu link is still scrolling past it. Until the visitor scrolls themselves,
  // the part they asked for is kept in place.
  var goal = null, goalUntil = 0;
  function letGo() { goal = null; }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"], a[href^="/#"]'), id = a && a.getAttribute("href").split("#")[1];
    goal = id ? document.getElementById(id) : null; goalUntil = Date.now() + 9000;
  });
  ["wheel", "touchmove", "keydown"].forEach(function (t) { addEventListener(t, letGo, { passive: true }); });
  if (location.hash.length > 1) { goal = document.getElementById(location.hash.slice(1)); goalUntil = Date.now() + 9000; }
  if ("ResizeObserver" in window) new ResizeObserver(function () { if (goal && Date.now() < goalUntil) goal.scrollIntoView({ behavior: "auto" }); }).observe(document.body);

  // -------------------------------------------------------- in-page backend
  var CONFIG = { watermark: true, questions: [], starColor: "#FFB400", accentColor: "#111111", heading: null, qaEnabled: true, reward: null };
  function store(reviews, perPage) { return { reviews: reviews, perPage: perPage || 6 }; }
  function stats(list) {
    var d = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, t = 0, v = 0;
    list.forEach(function (r) { d[r.rating]++; t += r.rating; if (r.verified) v++; });
    return { count: list.length, average: list.length ? Math.round((t / list.length) * 10) / 10 : 0, distribution: d, verifiedPercent: list.length ? Math.round((v / list.length) * 100) : 0 };
  }
  var SORT = {
    newest: function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; },
    highest: function (a, b) { return b.rating - a.rating; },
    lowest: function (a, b) { return a.rating - b.rating; },
    media: function (a, b) { return b.media.length - a.media.length; },
    helpful: function (a, b) { return (b.helpful || 0) - (a.helpful || 0); }
  };
  function list(st, q) {
    if (q.get("mode") === "carousel") return { summary: stats(st.reviews), reviews: st.reviews.filter(function (r) { return r.rating >= (Number(q.get("min_rating")) || 4) && r.body; }).sort(SORT.media).slice(0, Number(q.get("limit")) || 12), config: CONFIG };
    var page = Number(q.get("page")) || 1, size = Number(q.get("per_page")) || st.perPage, rating = Number(q.get("rating")) || 0;
    var all = st.reviews.slice().sort(SORT[q.get("sort")] || SORT.newest), hit = rating ? all.filter(function (r) { return r.rating === rating; }) : all, media = [];
    all.forEach(function (r) { r.media.forEach(function (m) { if (media.length < 12) media.push({ type: m.type, url: m.url, thumbnailUrl: m.thumb }); }); });
    return { page: page, pages: Math.max(1, Math.ceil(hit.length / size)), total: hit.length, reviews: hit.slice((page - 1) * size, page * size), summary: stats(st.reviews), gallery: page === 1 ? media : null, config: CONFIG };
  }
  var stores = {}, nid = 1000, realFetch = window.fetch.bind(window);
  function submit(st, fd) {
    var files = fd.getAll("media").filter(function (f) { return f && f.size; }).slice(0, 5);
    var r = { id: "you" + nid++, rating: Number(fd.get("rating")), title: String(fd.get("title") || "").trim(), body: String(fd.get("body") || "").trim(), author: String(fd.get("name") || "").trim() || "You", createdAt: new Date().toISOString(), verified: false, helpful: 0, productTitle: "Dusk Mug", productHandle: "dusk-mug",
      // "#" keeps the widget's ?width= suffix out of the blob address
      media: files.map(function (f) { return { type: /^video/.test(f.type) ? "video" : "image", url: URL.createObjectURL(f) + "#", thumb: null }; }) };
    if (window.hi) hi("Review sent", r.rating + (r.rating === 1 ? " star" : " stars") + (r.media.length ? ", with a photo" : "")); st.reviews.push(r); setTimeout(function () { reviewed(st); }, 1400);
    return { ok: true, status: "published", reward: null, rejectedFiles: 0 };
  }
  window.fetch = function (url, opt) {
    var m = typeof url === "string" && /^\/__(\w+)\/(\w+)(\?.*)?$/.exec(url), st = m && stores[m[1]];
    if (!st) return realFetch(url, opt);
    var body = m[2] === "submit" ? submit(st, opt.body) : m[2] === "helpful" ? { ok: true } : list(st, new URLSearchParams(m[3] || ""));
    return new Promise(function (ok) { setTimeout(function () { ok(new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } })); }, m[2] === "submit" ? 500 : 60); });
  };

  // ------------------------------------------------------- the real widget
  var i18n = $("[data-bb-i18n]"), langs = null, locale = "en", loaded = null;
  function strings() { return langs ? Promise.resolve(langs) : realFetch("/widget/i18n.json").then(function (r) { return r.json(); }).then(function (j) { return (langs = j); }); }
  // The widget reads its strings once, so a new language means a fresh copy of the script.
  function widgetScript() {
    return strings().then(function (l) {
      i18n.textContent = JSON.stringify(l[locale]);
      return new Promise(function (ok, no) { delete window.__brainbox; var s = document.createElement("script"); s.src = "/widget/brainbox.js"; s.onload = ok; s.onerror = no; document.body.appendChild(s); });
    });
  }
  function ready() { return loaded || (loaded = widgetScript()); }
  function mount(host, name, kind, title, heading) {
    var el = document.createElement("div"); el.className = kind === "carousel" ? "bb bb-widget" : "bb bb-rv bb-widget"; el.lang = locale;
    el.setAttribute("style", styleVars()); el.setAttribute("data-bb-widget", kind);
    // The same attributes the theme blocks print.
    var set = { look: design, bbWrite: "/widget/bb-write.js", bbWriteCss: "/widget/bb-write.css", bbCarousel: "/widget/bb-carousel.js", bbShow: "/widget/bb-show.js", showMedia: "true", minRating: "4", limit: "8", autoplay: "true", showProduct: "true", arrangement: "3d", rootUrl: "#", bbApi: "/__" + name, productId: "1", productTitle: title, productHandle: "x", perPage: String(stores[name].perPage), showForm: String(name === "demo"), layout: "grid", locale: locale };
    for (var k in set) el.dataset[k] = set[k];
    var h = document.createElement("h3"); h.className = kind === "carousel" ? "bb-title bb-title--center" : "bb-title"; h.textContent = heading; el.appendChild(h);
    var m = document.createElement("div"); m.className = "bb-mount"; el.appendChild(m);
    host.textContent = ""; host.appendChild(el);
    if (window.__brainbox) window.__brainbox.scan(host);
    return el;
  }
  var design = "glass", NAMES = { glass: "Liquid glass", paper: "Paper", poster: "Poster", clean: "Clean" };
  var look = { "--bb-star": "#ffb400", "--bb-accent": "#1a0f3d", "--bb-radius": "12px" };
  function onAccent(hex) { var c = [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16) / 255; }); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 > 0.6 ? "#111" : "#fff"; }
  function styleVars() { var s = ""; for (var k in look) s += k + ":" + look[k] + ";"; return s + "--bb-on-accent:" + onAccent(look["--bb-accent"]); }
  function restyle() { document.querySelectorAll("#demo > .bb, #turn > .bb, #badge > .bb-badge").forEach(function (el) { el.setAttribute("style", styleVars()); }); }
  document.querySelectorAll(".sw").forEach(function (g) {
    g.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; look[g.dataset.var] = b.dataset.c; g.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); if (window.hi) hi(g.dataset.var === "--bb-star" ? "Star colour" : "Button colour", b.getAttribute("aria-label")); restyle(); });
  });
  document.querySelectorAll(".looks").forEach(function (g) {
    g.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b || b.dataset.look === design) return;
      design = b.dataset.look; if (window.hi) hi("Look", NAMES[design]);
      document.querySelectorAll(".looks button").forEach(function (x) { x.setAttribute("aria-pressed", String(x.dataset.look === design)); });
      ready().then(function () { demo(); turn(); });
    });
  });
  $("#dark").addEventListener("click", function () {
    var on = $("#shop").classList.toggle("is-dark"); this.setAttribute("aria-pressed", String(on)); if (window.hi) hi("Dark store", on ? "on" : "off");
    look["--bb-accent"] = on ? "#ffffff" : "#1a0f3d";
    document.querySelectorAll('.sw[data-var="--bb-accent"] button').forEach(function (x) { x.setAttribute("aria-pressed", String(!on && x.dataset.c === "#1a0f3d")); });
    ready().then(demo);
  });
  $("#lang").addEventListener("change", function () {
    locale = this.value; loaded = widgetScript(); if (window.hi) hi("Language", this.options[this.selectedIndex].text);
    // dates follow the page language, so lend the widget the right one while it draws
    var page = document.documentElement; page.lang = locale; loaded.then(demo); setTimeout(function () { page.lang = "en"; }, 900);
  });

  // ------------------------------------------------------------ demo store
  function ago(d) { return new Date(Date.now() - d * 864e5).toISOString(); }
  function pic(n) { return { type: "image", url: "/shots/" + n + ".webp", thumb: null }; }
  stores.demo = store([
    { id: 1, rating: 5, title: "Bought it twice", body: "One for home and one for my desk at work. The colour is even deeper in person.", author: "Tunde A.", country: "NG", createdAt: ago(2), verified: true, helpful: 6, media: [pic("pair")] },
    { id: 2, rating: 5, title: "Morning coffee, sorted", body: "Good weight, comfortable handle, keeps the coffee warm long enough for me to forget about it.", author: "Lena P.", country: "DE", createdAt: ago(5), verified: true, helpful: 4, media: [pic("window")] },
    { id: 3, rating: 4, title: "Lovely, a bit darker than expected", body: "On my screen it looked lighter. Still really like it, just know it's a deep violet.", author: "Yuki O.", country: "JP", createdAt: ago(9), verified: true, helpful: 9, media: [], reply: "Thanks Yuki. That's fair, we've added a photo in daylight to the page." },
    { id: 4, rating: 5, title: "", body: "Got it as a gift for my sister and she asked where it was from. Ordering another.", author: "Marco R.", country: "IT", createdAt: ago(14), verified: true, helpful: 2, media: [] },
    { id: 5, rating: 3, title: "Nice mug, dented box", body: "The mug is fine but the box was crushed on one side. Would have been awkward as a gift.", author: "Brian S.", country: "US", createdAt: ago(21), verified: true, helpful: 3, media: [], reply: "Sorry about that Brian. We've switched to a thicker box." },
    { id: 6, rating: 5, title: "Late night reading mug", body: "This one lives next to my book now. Dishwasher hasn't hurt it so far.", author: "Aisha K.", country: "GB", createdAt: ago(26), verified: true, helpful: 5, media: [pic("night")] },
    { id: 7, rating: 5, title: "Exactly as pictured", body: "Arrived early and looks like the photos.", author: "Sofia M.", country: "ES", createdAt: ago(33), verified: true, helpful: 1, media: [] },
    { id: 8, rating: 5, title: "Solid", body: "Feels like it will last. No complaints.", author: "Jonas V.", country: "NL", createdAt: ago(40), verified: true, helpful: 0, media: [] }
  ], 6);
  stores.demo.reviews.forEach(function (r) { r.productTitle = "Dusk Mug"; r.productHandle = "dusk-mug"; });
  /** The stars under the product title: what blocks/star-rating.liquid prints. */
  function badge() {
    var s = stats(stores.demo.reviews), t = (langs && langs[locale]) || {}, box = $("#badge"), stars = "";
    for (var i = 0; i < 5; i++) { var f = Math.round((s.average - i) * 100); stars += '<span class="bb-stars__s' + (f >= 100 ? " is-on" : "") + '" aria-hidden="true"' + (f > 0 && f < 100 ? ' style="--f:' + f + '%"' : "") + "></span>"; }
    box.innerHTML = '<div class="bb-badge" data-look="' + design + '"><a class="bb-badge__in" href="#demo"><span class="bb-stars" role="img">' + stars + '</span><span class="bb-badge__avg"></span><span class="bb-badge__count"></span></a></div>';
    box.firstChild.setAttribute("style", styleVars());
    box.querySelector(".bb-stars").setAttribute("aria-label", s.average + " out of 5 stars");
    box.querySelector(".bb-badge__avg").textContent = s.average.toFixed(1); box.querySelector(".bb-badge__count").textContent = (t.reviews_other || "[count] reviews").replace("[count]", s.count);
  }
  function demo() { badge(); mount($("#demo"), "demo", "reviews", "Dusk Mug", ((langs && langs[locale]) || {}).reviews_heading || "Customer Reviews"); }
  /** The home page carousel, drawn when it comes near. */
  var turning = false;
  function turn(first) { if (first) turning = true; if (turning) mount($("#turn"), "demo", "carousel", "Dusk Mug", ((langs && langs[locale]) || {}).carousel_heading || "What our customers say"); }
  function reviewed(st) {
    if (st !== stores.demo) return; badge();
    $("#told").innerHTML = '<div class="told"><svg aria-hidden="true"><use href="#star"/></svg><span>Your review is live and the average just moved. It has no Verified buyer badge because you didn\'t buy the mug. Only real orders get one.</span></div>';
  }
  $("#write").addEventListener("click", function () {
    ready().then(function () { var b = $("#demo .bb-summary .bb-btn--primary"), f = $("#demo .bb-write"); if (f) f.scrollIntoView({ behavior: "smooth", block: "center" }); else if (b) b.click(); });
  });

  // ------------------------------------------------- CSV: same rules as the app
  function parseCsv(text) {
    var s = text.replace(/^\uFEFF/, ""), rows = [], row = [], f = "", q = false, nl = s.indexOf("\n"), first = nl < 0 ? s : s.slice(0, nl);
    var sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
      else f += c;
    }
    if (f.length || row.length) { row.push(f); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (v) { return v.trim() !== ""; }); });
  }
  var COLS = {
    rating: "rating review_score score stars star star_rating review_rating", title: "title review_title headline subject", body: "body review review_content content review_body text comment review_text message",
    author: "reviewer_name author name nickname display_name full_name customer_name reviewer user_name author_name", country: "country country_code location reviewer_country buyer_country",
    date: "review_date date created_at createdat date_created published_at submitted_at time", media: "picture_urls photo_urls photos images image_urls img pictures media image photo video_url video_urls",
    reply: "reply merchant_reply response store_reply comment_reply reply_content", pid: "product_id productid shopify_product_id", handle: "product_handle handle producthandle", ptitle: "product_title product_name product"
  };
  function norm(h) { return h.trim().toLowerCase().replace(/[\s.-]+/g, "_"); }
  function format(h) {
    var has = function (x) { return h.indexOf(x) >= 0; };
    if (has("curated") && has("picture_urls")) return "Judge.me"; if (has("verified_purchase") && has("nickname")) return "Loox";
    if (has("review_score") && has("review_content")) return "Yotpo"; if (has("producthandle") || (has("productid") && has("author"))) return "Stamped"; return "";
  }
  function when(v) { v = v.trim(); var d = /^\d{10,13}$/.test(v) ? new Date(v.length === 10 ? v * 1000 : +v) : new Date(v); return isNaN(d) || d > Date.now() + 864e5 ? new Date() : d; }
  function readReviews(text) {
    var t = parseCsv(text); if (t.length < 2) throw new Error("That file has no rows in it. Export your reviews again and try that file.");
    var h = t[0].map(norm), col = {}, k;
    for (k in COLS) COLS[k].split(" ").some(function (n) { var i = h.indexOf(n); if (i >= 0) { col[k] = i; return true; } });
    if (col.rating === undefined || col.body === undefined) throw new Error("We couldn't find a rating and a review text column. Is this a reviews export?");
    if (col.pid === undefined && col.handle === undefined) throw new Error("We couldn't find a product column. The file needs product_handle or product_id.");
    var out = [], skipped = 0;
    t.slice(1).forEach(function (r, i) {
      var g = function (f) { return col[f] === undefined ? "" : (r[col[f]] || "").trim(); }, n = parseFloat(g("rating")) || 0, cc = g("country"), handle = g("handle") || g("pid").replace(/\D/g, "");
      n = Math.round(n > 5 && n <= 100 ? n / 20 : n);
      if (n < 1 || n > 5 || (!g("body") && !g("title")) || !handle) { skipped++; return; }
      out.push({ id: "c" + i, rating: n, title: g("title").slice(0, 150), body: (g("body") || g("title")).slice(0, 5000), author: g("author").slice(0, 80) || "Anonymous", country: /^[a-z]{2}$/i.test(cc) ? cc.toUpperCase() : null, createdAt: when(g("date")).toISOString(), verified: false, helpful: 0,
        media: g("media").split(/[,\s|;]+/).filter(function (u) { return /^https?:\/\//i.test(u); }).map(function (u) { return { type: /\.(mp4|mov|webm)(\?|$)/i.test(u) ? "video" : "image", url: u, thumb: null }; }),
        reply: g("reply") || null, productHandle: handle, productTitle: g("ptitle") || handle.replace(/[-_]+/g, " ").replace(/^\w/, function (c) { return c.toUpperCase(); }) });
    });
    if (!out.length) throw new Error("No reviews with a rating and text in that file.");
    return { rows: out, skipped: skipped, format: format(h) };
  }
  var got = null, drop = $("#drop"), file = $("#file"), msg = $("#dropmsg");
  function count(el, to, dec) {
    if (still) { el.textContent = to.toFixed(dec || 0); return; }
    var t0 = performance.now(); (function f(n) { var k = Math.min(1, (n - t0) / 1100), v = to * (1 - Math.pow(1 - k, 4)); el.textContent = dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US"); if (k < 1) requestAnimationFrame(f); })(t0);
  }
  function showYours() {
    var min = +$("#f-min").value, pics = $("#f-pics").checked, prod = $("#f-prod").value;
    stores.yours = store(got.rows.filter(function (r) { return r.rating >= min && (!pics || r.media.length) && (!prod || r.productHandle === prod); }), 6);
    mount($("#yours"), "yours", prod ? "reviews" : "all", prod, "Your reviews, in BrainBox");
  }
  function use(text, isSample) {
    try { got = readReviews(text); } catch (e) { msg.textContent = e.message; msg.className = "err"; return; }
    msg.className = ""; msg.textContent = isSample ? "Showing the sample file. Drop your own any time." : "Read in your browser. Drop another file any time.";
    var by = {}, sel = $("#f-prod"), s = stats(got.rows);
    got.rows.forEach(function (r) { (by[r.productHandle] = by[r.productHandle] || { t: r.productTitle, n: 0 }).n++; });
    sel.textContent = ""; var keys = Object.keys(by).sort(function (a, b) { return by[b].n - by[a].n; }).slice(0, 200);
    sel.add(new Option("All products", "")); keys.forEach(function (k) { sel.add(new Option(by[k].t + " (" + by[k].n + ")", k)); });
    $("#f-min").value = "1"; $("#f-pics").checked = false;
    if (window.hi) hi(isSample ? "Sample file" : "Their own file", isSample ? "" : s.count + " reviews" + (got.format ? ", " + got.format : ""), "csv");
    var word = s.count === 1 ? "review" : "reviews"; $("#n-src").textContent = isSample ? "sample " + word : word + (got.format ? " from " + got.format : " found");
    $("#found").classList.add("on");
    count($("#n-all"), s.count); count($("#n-pics"), got.rows.filter(function (r) { return r.media.length; }).length); count($("#n-avg"), s.average, 1); count($("#n-skip"), got.skipped);
    ready().then(function () { showYours(); $("#found").scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" }); });
  }
  function read(f) {
    if (!f) return; if (f.size > 25 * 1048576) { msg.textContent = "That file is over 25 MB. Split it and try one part."; msg.className = "err"; return; }
    msg.className = ""; msg.textContent = "Reading " + f.name + "…"; f.text().then(function (t) { setTimeout(function () { use(t); }, 30); });
  }
  $("#pick").addEventListener("click", function () { file.click(); });
  file.addEventListener("change", function () { read(file.files[0]); file.value = ""; });
  var depth = 0;
  addEventListener("dragover", function (e) { e.preventDefault(); });
  addEventListener("drop", function (e) { e.preventDefault(); });
  drop.addEventListener("dragenter", function () { depth++; drop.classList.add("over"); });
  drop.addEventListener("dragleave", function () { if (--depth <= 0) { depth = 0; drop.classList.remove("over"); } });
  drop.addEventListener("drop", function (e) { depth = 0; drop.classList.remove("over"); read(e.dataTransfer.files[0]); });
  ["#f-prod", "#f-min", "#f-pics"].forEach(function (s) { $(s).addEventListener("change", showYours); });
  $("#found").addEventListener("click", function (e) { if (e.target.closest(".bb-review__product")) e.preventDefault(); });
  $("#samplecsv").addEventListener("click", function () {
    var o = location.origin + "/shots/", rows = [
      ["Bought it twice", "One for home and one for my desk.", 5, "2026-11-28", "Tunde A.", "dusk-mug", "", o + "pair.webp"], ["Good weight", "Comfortable handle, and the glaze is beautiful.", 5, "2026-11-21", "Lena P.", "dusk-mug", "", o + "window.webp"],
      ["Darker than on screen", "Still love it, just know it's a deep violet.", 4, "2026-11-12", "Yuki O.", "dusk-mug", "Thanks Yuki, we added a daylight photo.", ""], ["", "Second time buying, still perfect.", 5, "2026-11-02", "Aisha K.", "linen-apron", "", ""],
      ["Great pockets", "Deep enough for a phone and a tea towel.", 5, "2026-10-27", "Marco R.", "linen-apron", "", ""], ["Runs long", "I'm 160 cm and had to fold the top. Fabric is lovely.", 3, "2026-10-19", "Sofia M.", "linen-apron", "Thank you, a shorter size is coming.", ""],
      ["Smells like a forest", "Burns evenly and lasts for ages.", 5, "2026-10-08", "Jonas V.", "cedar-candle", "", ""], ["Subtle", "Nice scent but too light for a big room.", 3, "2026-09-30", "Brian S.", "cedar-candle", "", ""],
      ["Night reading", "Lives next to my book now.", 5, "2026-09-22", "Ngozi E.", "dusk-mug", "", o + "night.webp"], ["Arrived early", "Exactly as pictured.", 5, "2026-09-14", "Paul D.", "cedar-candle", "", ""], ["Chipped", "Handle had a tiny chip. Support replaced it in two days.", 2, "2026-09-03", "Hana S.", "dusk-mug", "Sorry Hana, glad the new one is right.", ""], ["", "", 5, "2026-08-30", "No text", "dusk-mug", "", ""]
    ], esc = function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; };
    use("title,body,rating,review_date,curated,reviewer_name,product_handle,reply,picture_urls\n" + rows.map(function (r) { return [r[0], r[1], r[2], r[3], "ok", r[4], r[5], r[6], r[7]].map(esc).join(","); }).join("\n"), true);
  });

  // Load the widget when the demo is getting close, like it does on a store.
  function begin() { badge(); ready().then(demo); }
  function beginTurn() { ready().then(function () { turn(true); }); }
  if ("IntersectionObserver" in window) { var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { io.disconnect(); begin(); } }, { rootMargin: "1400px 0px" }); io.observe($("#try"));
    var io2 = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { io2.disconnect(); beginTurn(); } }, { rootMargin: "500px 0px" }); io2.observe($("#looks")); } else { begin(); beginTurn(); }
})();
