/* Counts visits to this website for ourselves: which pages and buttons get used, and roughly from where.
   No cookies, nothing stored in your browser, no other company involved, and never what you type.
   What happens with it is in /privacy. */
(function () {
  "use strict";
  window.hi = function () {};
  try {
    if (/[?&]count=(off|on)\b/.test(location.search)) {
      // The owner switches off counting for their own device with ?count=off.
      var off = /count=off/.test(location.search);
      if (off) localStorage.setItem("bb-nocount", "1"); else localStorage.removeItem("bb-nocount");
      addEventListener("DOMContentLoaded", function () { var p = document.createElement("p"); p.setAttribute("role", "status"); p.textContent = off ? "Done. Visits from this browser aren't counted any more." : "Visits from this browser are counted again."; p.style.cssText = "position:fixed;z-index:99;left:50%;bottom:24px;transform:translateX(-50%);margin:0;padding:14px 22px;border-radius:14px;background:#1a0f3d;color:#fff;font:600 16px/1.4 system-ui;box-shadow:0 20px 50px -20px #000"; document.body.appendChild(p); setTimeout(function () { p.remove(); }, 6000); });
    }
    if (localStorage.getItem("bb-nocount")) return;
  } catch (e) { /* storage is blocked, so there is nothing to look up */ }
  if (navigator.webdriver || !navigator.sendBeacon) return;

  var AREAS = { hero: "Top", story: "How it works", looks: "Four looks", try: "Demo", inside: "Inside the app", switch: "Switch apps", news: "What's new", pricing: "Pricing", faq: "Questions", outro: "Bottom" };
  var queue = [], total = 0, deepest = 0, active = 0, sent = 0, touched = Date.now(), first = true, seen = {}, q = new URLSearchParams(location.search);
  function clean(s, n) { return String(s || "").replace(/\s+/g, " ").trim().slice(0, n); }
  function note(type, label, place, detail) {
    if (total >= 300) return; total++;
    queue.push({ type: type, label: clean(label, 80), place: clean(place, 40), detail: clean(detail, 120), at: Date.now() });
    if (type === "install" || queue.length > 30) flush();
  }
  function flush() {
    var now = Date.now(), seconds = active - sent;
    if (!queue.length && seconds < 5) return;
    var body = { page: location.pathname, width: innerWidth, scroll: deepest, seconds: seconds, lang: navigator.language, events: queue.splice(0, 50).map(function (e) { return { type: e.type, label: e.label, place: e.place, detail: e.detail, ago: now - e.at }; }) };
    if (first) { first = false; body.from = document.referrer.slice(0, 300); body.tag = q.get("utm_source") || q.get("ref") || ""; body.campaign = q.get("utm_campaign") || ""; }
    sent = active;
    navigator.sendBeacon("/api/hi", JSON.stringify(body));
  }
  /** For the page's own code: hi("Look", "Paper"). */
  window.hi = function (label, detail, type) { note(type || "demo", label, type === "csv" ? "Switch apps" : "Demo", detail); };

  function areaOf(el) { var a = el.closest("header.nav, footer, [id]"); while (a && !a.matches("header.nav, footer") && !AREAS[a.id]) a = a.parentElement && a.parentElement.closest("header.nav, footer, [id]"); return !a ? "" : a.matches("header.nav") ? "Menu" : a.matches("footer") ? "Footer" : AREAS[a.id]; }
  addEventListener("click", function (e) {
    var el = e.target instanceof Element && e.target.closest("a, button, summary, [role=button]"); if (!el) return;
    if (el.closest(".tune, .looks")) return; // the demo reports these itself
    var name = el.getAttribute("aria-label") || el.textContent || el.getAttribute("title") || el.getAttribute("href") || "Button", plan = el.closest(".plan");
    if (el.matches("summary")) { if (!el.parentElement.open) note("faq", name, areaOf(el)); return; }
    // Only what a button says. Reviews that visitors write in the demo can hold links and names, so those are left out.
    if (el.closest(".bb-review, .bb-card, [data-private]")) name = "Something in a review";
    if (/\.(jpe?g|png|gif|webp|heic|avif|mp4|mov|webm|csv)\b/i.test(name)) name = "A file they picked";
    if (el.matches('a[href*="apps.shopify.com"]')) note("install", name, plan ? (plan.classList.contains("pro") ? "Pro plan" : "Free plan") : areaOf(el)); else note("click", name, areaOf(el));
  }, true);
  function depth() { var h = document.documentElement.scrollHeight - innerHeight; deepest = Math.max(deepest, h > 40 ? Math.min(100, Math.round((scrollY / h) * 100)) : 100); }
  ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"].forEach(function (t) { addEventListener(t, function () { touched = Date.now(); }, { passive: true, capture: true }); });
  addEventListener("scroll", depth, { passive: true });
  setInterval(function () { if (!document.hidden && Date.now() - touched < 30000) active++; }, 1000);
  setInterval(flush, 5000);
  addEventListener("visibilitychange", function () { if (document.hidden) flush(); });
  addEventListener("pagehide", flush);
  var broken = 0;
  addEventListener("error", function (e) { if (!e.message || /ResizeObserver loop|^Script error/.test(e.message) || broken++ >= 3) return; note("error", e.message, location.pathname, clean((e.filename || "").split("?")[0].split("/").pop() + ":" + e.lineno, 60)); });
  function start() {
    note("view", document.title.split(/[:|]/)[0] || location.pathname, "", location.pathname); depth();
    if (!("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { var id = e.target.id; if (e.isIntersecting && !seen[id]) { seen[id] = 1; io.unobserve(e.target); note("see", AREAS[id]); } });
    }, { rootMargin: "-35% 0px -35% 0px" });
    Object.keys(AREAS).forEach(function (id) { var el = document.getElementById(id); if (el && id !== "hero") io.observe(el); });
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", start); else start();
})();
