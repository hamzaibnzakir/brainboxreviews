/* Runs inside the product page (MAIN world). Defines window.__bbExtract(maxPages)
 * which returns { site, title, reviews, note }. Each reader is best effort:
 * marketplaces change their pages, so several strategies are tried in order. */
(function () {
  if (window.__bbExtract) return;

  function txt(el) {
    return el ? (el.textContent || "").replace(/\s+\n/g, "\n").replace(/[ \t]+/g, " ").trim() : "";
  }
  function num(v) {
    var n = parseFloat(String(v || "").replace(",", "."));
    return isNaN(n) ? 0 : n;
  }
  function abs(u) {
    if (!u) return "";
    if (u.indexOf("//") === 0) return "https:" + u;
    try { return new URL(u, location.href).href; } catch (e) { return ""; }
  }
  function media(urls) {
    var seen = {};
    return urls.map(abs).filter(function (u) {
      if (!/^https:\/\//.test(u) || seen[u]) return false;
      seen[u] = 1;
      return true;
    }).slice(0, 10).map(function (u) {
      return { url: u, type: /\.(mp4|mov|webm)(\?|$)/i.test(u) ? "video" : "image" };
    });
  }
  var COUNTRY = { "united states": "US", "united kingdom": "GB", canada: "CA", australia: "AU", germany: "DE", france: "FR", italy: "IT", spain: "ES", netherlands: "NL", india: "IN", japan: "JP", mexico: "MX", brazil: "BR", "united arab emirates": "AE", "saudi arabia": "SA", singapore: "SG", sweden: "SE", poland: "PL", belgium: "BE", turkey: "TR", egypt: "EG" };

  // ---------------------------------------------------------------- Amazon
  function amazonFromDoc(doc) {
    return Array.prototype.map.call(doc.querySelectorAll('[data-hook="review"]'), function (el) {
      var stars = el.querySelector('[data-hook="review-star-rating"] .a-icon-alt, [data-hook="cmps-review-star-rating"] .a-icon-alt');
      var titleEl = el.querySelector('[data-hook="review-title"]');
      var spans = titleEl ? titleEl.querySelectorAll("span") : [];
      var date = txt(el.querySelector('[data-hook="review-date"]'));
      var country = (date.match(/Reviewed in (?:the )?(.+?) on/i) || [])[1] || "";
      return {
        externalId: el.id || null,
        rating: Math.round(num(txt(stars))),
        title: (txt(spans[spans.length - 1]) || txt(titleEl)).replace(/^\d(\.\d)? out of 5 stars\s*/i, ""),
        body: txt(el.querySelector('[data-hook="review-body"]')),
        authorName: txt(el.querySelector(".a-profile-name")) || "Amazon customer",
        authorCountry: COUNTRY[country.toLowerCase()] || null,
        createdAt: date.replace(/^.* on /, ""),
        media: media(Array.prototype.map.call(el.querySelectorAll("img.review-image-tile, [data-hook='review-image-tile']"), function (i) {
          return (i.getAttribute("data-src") || i.getAttribute("src") || "").replace(/\._[A-Z0-9_,]+_?\./, ".");
        })),
      };
    });
  }
  async function amazon(maxPages) {
    var reviews = amazonFromDoc(document);
    var asin = (location.pathname.match(/\/(?:dp|gp\/product|product-reviews)\/([A-Z0-9]{10})/) || [])[1];
    var note = "";
    if (asin) {
      for (var p = 1; p <= maxPages; p++) {
        try {
          var res = await fetch("/product-reviews/" + asin + "/?reviewerType=all_reviews&sortBy=recent&pageNumber=" + p, { credentials: "include" });
          if (!res.ok) break;
          var doc = new DOMParser().parseFromString(await res.text(), "text/html");
          var more = amazonFromDoc(doc);
          if (!more.length) {
            if (p === 1 && /signin|ap\/signin/i.test(res.url)) note = "Sign in to Amazon to import more than the reviews shown on the product page.";
            break;
          }
          reviews = reviews.concat(more);
          await new Promise(function (r) { setTimeout(r, 700); });
        } catch (e) { break; }
      }
    }
    return { reviews: reviews, note: note };
  }

  // ------------------------------------------------------ Review app widgets
  function reviewApps() {
    var out = [];
    document.querySelectorAll(".jdgm-rev").forEach(function (el) {
      var r = el.querySelector(".jdgm-rev__rating");
      out.push({
        externalId: el.getAttribute("data-review-id"),
        rating: Math.round(num(r && r.getAttribute("data-score"))),
        title: txt(el.querySelector(".jdgm-rev__title")),
        body: txt(el.querySelector(".jdgm-rev__body")),
        authorName: txt(el.querySelector(".jdgm-rev__author")),
        createdAt: (el.querySelector(".jdgm-rev__timestamp") || {}).getAttribute ? el.querySelector(".jdgm-rev__timestamp").getAttribute("data-content") : null,
        media: media(Array.prototype.map.call(el.querySelectorAll(".jdgm-rev__pic-link, .jdgm-rev__pic-img"), function (a) {
          return a.getAttribute("href") || a.getAttribute("data-src") || a.getAttribute("src");
        })),
      });
    });
    document.querySelectorAll(".stamped-review").forEach(function (el) {
      var r = el.querySelector(".stamped-starratings");
      out.push({
        externalId: el.getAttribute("id"),
        rating: Math.round(num(r && r.getAttribute("data-rating"))),
        title: txt(el.querySelector(".stamped-review-header-title")),
        body: txt(el.querySelector(".stamped-review-content-body")),
        authorName: txt(el.querySelector(".author")),
        createdAt: txt(el.querySelector(".created")),
        media: media(Array.prototype.map.call(el.querySelectorAll(".stamped-review-image img, a[data-image]"), function (i) { return i.getAttribute("data-image") || i.getAttribute("src"); })),
      });
    });
    document.querySelectorAll(".yotpo-review").forEach(function (el) {
      var sr = txt(el.querySelector(".yotpo-sr-only, .sr-only"));
      var rating = Math.round(num((sr.match(/(\d(\.\d)?)/) || [])[1])) || el.querySelectorAll(".yotpo-icon-star, .star-full").length;
      out.push({
        externalId: el.getAttribute("data-review-id"),
        rating: rating,
        title: txt(el.querySelector(".content-title, .yotpo-review-title")),
        body: txt(el.querySelector(".content-review, .yotpo-read-more-text, .yotpo-review-content")),
        authorName: txt(el.querySelector(".yotpo-user-name, .yotpo-reviewer-name")),
        createdAt: txt(el.querySelector(".yotpo-review-date, .yotpo-date")),
        media: media(Array.prototype.map.call(el.querySelectorAll(".yotpo-image-wrapper img, .yotpo-media img"), function (i) { return i.getAttribute("data-src") || i.getAttribute("src"); })),
      });
    });
    document.querySelectorAll(".spr-review").forEach(function (el) {
      var r = el.querySelector(".spr-starratings");
      var byline = txt(el.querySelector(".spr-review-header-byline"));
      out.push({
        externalId: el.getAttribute("id"),
        rating: Math.round(num(((r && r.getAttribute("aria-label")) || "").split(" ")[0])),
        title: txt(el.querySelector(".spr-review-header-title")),
        body: txt(el.querySelector(".spr-review-content-body")),
        authorName: (byline.split(" on ")[0] || "").trim(),
        createdAt: byline.split(" on ")[1] || null,
      });
    });
    return out;
  }

  // ------------------------------------------------------------- JSON-LD
  function jsonLd() {
    var out = [];
    function visit(n) {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach(visit);
      var type = n["@type"];
      if (type === "Review" || (Array.isArray(type) && type.indexOf("Review") > -1)) {
        var rr = n.reviewRating || {};
        var best = num(rr.bestRating) || 5;
        var a = n.author;
        out.push({
          rating: Math.round((num(rr.ratingValue) / best) * 5),
          title: n.name || "",
          body: String(n.reviewBody || n.description || ""),
          authorName: typeof a === "string" ? a : (a && a.name) || "Customer",
          createdAt: n.datePublished || null,
        });
      }
      Object.keys(n).forEach(function (k) { visit(n[k]); });
    }
    document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
      try { visit(JSON.parse(s.textContent)); } catch (e) { /* not readable */ }
    });
    return out;
  }

  // ------------------------------------- Page state (Temu and other SPAs)
  var TEXT_KEYS = ["comment", "content", "reviewContent", "review_text", "reviewText", "text", "body"];
  var RATING_KEYS = ["score", "star", "rating", "goodsScore", "reviewScore", "stars"];
  var NAME_KEYS = ["name", "nickname", "nickName", "userName", "buyerName", "author", "reviewerName"];
  function pick(o, keys) {
    for (var i = 0; i < keys.length; i++) if (o[keys[i]] !== undefined && o[keys[i]] !== null && o[keys[i]] !== "") return o[keys[i]];
    return undefined;
  }
  function stateReviews() {
    var roots = [];
    ["rawData", "__INITIAL_STATE__", "__NEXT_DATA__", "__NUXT__", "__APOLLO_STATE__"].forEach(function (k) {
      try { if (window[k]) roots.push(window[k]); } catch (e) { /* not readable */ }
    });
    var found = [];
    var seen = new WeakSet();
    function walk(node, depth) {
      if (!node || typeof node !== "object" || depth > 14 || seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) {
        var hits = node.filter(function (it) {
          return it && typeof it === "object" && typeof pick(it, TEXT_KEYS) === "string" && pick(it, RATING_KEYS) !== undefined;
        });
        if (hits.length >= 2 && hits.length >= node.length / 2) {
          hits.forEach(function (it) {
            var user = it.user || it.userInfo || it.buyer || it;
            var rating = num(pick(it, RATING_KEYS));
            if (rating > 5) rating = rating > 10 ? rating / 20 : rating / 2;
            var pics = it.pictures || it.images || it.imageList || it.pics || [];
            found.push({
              externalId: it.reviewId || it.review_id || it.commentId || it.id || null,
              rating: Math.round(rating),
              body: String(pick(it, TEXT_KEYS) || ""),
              authorName: String(pick(user, NAME_KEYS) || "Customer"),
              createdAt: it.time || it.createTime || it.reviewTime || it.date || null,
              media: media((Array.isArray(pics) ? pics : []).map(function (p) { return typeof p === "string" ? p : p && (p.url || p.imgUrl || p.src); })),
            });
          });
          return;
        }
        node.forEach(function (n) { walk(n, depth + 1); });
        return;
      }
      Object.keys(node).forEach(function (k) {
        try { walk(node[k], depth + 1); } catch (e) { /* not readable */ }
      });
    }
    roots.forEach(function (r) { walk(r, 0); });
    return found;
  }

  function dedupe(list) {
    var seen = {};
    return list.filter(function (r) {
      if (!r || !(r.rating >= 1 && r.rating <= 5)) return false;
      var key = r.externalId || (r.authorName + "|" + (r.body || "").slice(0, 80));
      if (seen[key]) return false;
      seen[key] = 1;
      return true;
    });
  }

  window.__bbExtract = async function (maxPages) {
    var host = location.hostname;
    var title = (document.querySelector('meta[property="og:title"]') || {}).content || document.title;
    var site = /amazon\./.test(host) ? "amazon" : /temu\.com$/.test(host) ? "temu" : /aliexpress\./.test(host) ? "aliexpress" : "other";
    var reviews = [];
    var note = "";
    if (site === "amazon") {
      var a = await amazon(maxPages || 10);
      reviews = a.reviews;
      note = a.note;
    } else {
      reviews = reviewApps();
      if (!reviews.length) reviews = stateReviews();
      if (!reviews.length) reviews = jsonLd();
      if (!reviews.length && site === "temu") note = "Scroll down to the reviews and open “See all reviews”, then try again.";
    }
    return { site: site, title: title, reviews: dedupe(reviews), note: note };
  };
})();
