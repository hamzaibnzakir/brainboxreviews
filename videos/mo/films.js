/* Every film: story, shots, music. Beats at 150 BPM. Claims are checked against the App Store pages of 26 December 2026. */
var F30 = "Free plan: any number of orders, up to 30 review emails a day.", D26 = "Shopify App Store, 26 December 2026.", FILMS = {
  m02: () => FILM({ mu: { style: "jersey", seed: 1 } }, [
    [4, "", "flips", { w: ["your", "review app", ["your", "bill"], "ouch."], ac: [3], pal: ["white", "black"] }],
    [8, "flash", "prices", { top: "every month?", w: [["Judge.me", "$15", "Awesome plan"], ["Loox", "$49.99", "Convert plan"], ["Junip", "$79", "Growth plan"], ["Okendo", "$119", "Growth plan"]], st: 1.5, pal: "coral" }],
    [7, "whipU", "path", { pal: "white", w: ["we made", ["a new one", null, 210], "/", ["with a", null, 150], ["real", null, 260, "ac", 1], ["free plan", null, 240, "", 0, 1]], seed: 5 }],
    [6, "zoom", "count", { to: 10000, label: "orders? still free.", pal: "black" }],
    [6, "circle", "switches", { top: "all in it", w: ["Photo reviews", "Video reviews", "Q&A", "Every widget"], pal: "gold" }],
    [8, "out", "end", {}]]) || (fineAll(4, 12, "Prices a month. All four also have free plans. " + D26, 1), fineAll(12, 31, F30)),
  m03: () => FILM({ mu: { style: "glass", seed: 2 } }, [
    [6, "", "collage", { img: "mug", w: "nice mug.", w2: "says who?", s: 720 }],
    [5, "flash", "flips", { w: ["nobody.", ["zero", "reviews"], ["zero", "photos"], ["zero", "sales"], "so ask."], ac: [4], pal: ["black", "white"] }],
    [8, "circle", "mail", { it: "Ceramic mug, 1 item", ask: "How was<br>your mug?", img: "mug", w: "one tap." }],
    [6, "zoom", "ring", { w: ["now they", "say it", "for you"] }],
    [8, "out", "end", { w: "Ask. Collect. Show them off." }]]) || fineAll(11, 25, F30),
  m04: () => FILM({ mu: { style: "trap", seed: 3 } }, [
    [7.5, "", "path", { pal: "black", w: [["a review app", null, 190], ["with", null, 130], ["zero", null, 300, "ac"], ["reviews.", null, 260], "/", ["yeah,", null, 160, "", 1], ["that's us.", null, 230, "", 0, 1]], seed: 9 }],
    [5, "cut", "flips", { w: ["new", ["brand", "new"], ["small", "team"], ["big", "plans"], "hi."], pal: ["gold", "black"], ac: [] }],
    [6, "whipL", "path", { pal: "violet", w: [["tell us", null, 210], ["what's", null, 140], ["annoying", null, 260, "ac", 1], "/", ["we build", null, 190], ["the fix", null, 260, "", 0, 1]], seed: 4 }],
    [5, "cube", "switches", { top: "already in", w: ["Photo reviews", "Q&A", "Every widget"], pal: "white" }],
    [8, "zoom", "end", { w: "We read every comment." }]]),
  m05: () => FILM({ mu: { style: "glass", seed: 4 } }, [
    [8, "", "dots", { w: "five reviews", w2: "change everything", v: [.15, .3, .5, .75, 1] }],
    [6, "flash", "count", { to: 270, post: "%", label: "more likely to sell", top: "with five reviews", pal: "gold", sf: 1 }],
    [6, "whipR", "path", { pal: "white", w: [["not fifty.", null, 190], ["not", null, 130], ["five hundred.", null, 200], "/", ["five.", null, 380, "ac"]], seed: 7 }],
    [6, "zoom", "ring", { w: ["get", "your", "first five"], dir: -1 }],
    [8, "out", "end", {}]]) || (fineAll(8, 14, "A product with five reviews against one with none. Spiegel Research Center, Northwestern University."), fineAll(14, 26, F30)),
  /* ---- 3D worlds ---- */
  m06: () => FILM({ mu: { style: "jersey", seed: 6 } }, [
    [8, "", "loop", { s: "tower", w: [["one review", .1, 3.9, 200], ["at a time", 4, 8.2, 190, "", "#fff", 1]] }],
    [5, "whipU", "flips", { w: ["day one", "day ten", ["day", "300"], ["still", "free"], "nice."], pal: ["white", "violet"], ac: [3] }],
    [6, "zoom", "count", { to: 1000, label: "reviews? no limit.", pal: "gold" }],
    [6, "circle", "clip", { set: "D", map: [[0, 194], [4, 286], [6, 287]], w: [["stack them up", 1, 6.3, 190, 150, "#ffffff", 0, 1]], fine: "Sample reviews" }],
    [7, "flash", "end", { pal: "pink", w: "Free plan. Shopify App Store." }]]) || fineAll(8, 25, F30),
  m07: () => FILM({ mu: { style: "glass", seed: 7 } }, [
    [8, "", "loop", { s: "cube", w: [["reviews", .1, 3.9, 190], ["shouldn't be", 4, 8.2, 180, 170], ["a puzzle", 4.5, 8.2, 330, 230, "#4b1fe0", 1]] }],
    [6, "cube", "switches", { top: "so they're not", w: ["Asks by itself", "Reminds once", "Shows them off"], pal: "white" }],
    [6, "zoom", "clip", { set: "P", map: [[0, 6], [2.6, 32], [6, 62]], w: [["any page", 1.4, 6.3, 250, 200, "#ffffff", 0, 1]], fine: "Sample reviews" }],
    [6, "whipL", "path", { pal: "mint", w: [["no code.", null, 230], ["no card.", null, 230], ["no", null, 160], ["order limit.", null, 230, "", 0, 1]], seed: 6 }],
    [7, "out", "end", {}]]) || fineAll(8, 26, F30),
  m08: () => FILM({ mu: { style: "jersey", seed: 8 } }, [
    [4, "", "loop", { s: "steps", w: [["$15", .1, 2, 170, 330, "#ffe14d"], ["$49.99", 2, 4.2, 180, 300, "#ffe14d"]] }],
    [4, "flash", "loop", { s: "steps", off: 4, w: [["$119", .1, 2, 170, 330, "#ffe14d"], ["$299?!", 2, 4.2, 170, 330, "#ffe14d"]] }],
    [6, "whipU", "path", { pal: "white", w: [["every step", null, 210], ["costs", null, 150], ["more.", null, 280, "ac", 1]], seed: 8 }],
    [6, "whipU", "path", { pal: "violet", w: [["our", null, 150], ["first step", null, 230], "/", ["is", null, 150], ["free.", null, 340, "", 0, 1]], seed: 3 }],
    [5, "zoom", "clip", { set: "D", map: [[0, 288], [4, 336], [5, 336]], w: [["and it's a lot", .2, 5.3, 470, 170], ["less after that", 1.6, 5.3, 1120, 170, "#ffd36b", 1]] }],
    [7, "out", "end", { pal: "coral" }]]) || (fineAll(0, 14, "A month: Judge.me Awesome $15, Loox Convert $49.99, Okendo Growth $119 and Power $299. All three also have free plans. " + D26), fineAll(14, 20, F30), fineAll(20, 25, "Compared with the paid plans of Judge.me, Loox, Okendo and Junip. " + D26)),
  m09: () => FILM({ mu: { style: "trap", seed: 9 } }, [
    [8, "", "loop", { s: "locks", w: [["often", .1, 2.6, 170, 210], ["locked.", .8, 2.6, 330, 260, "#5a22f0"], ["open here.", 2.8, 8.2, 200, 210]] }],
    [8, "whipL", "loop", { s: "locks", off: 8, w: [["all of it", .1, 3.9, 170, 230], ["free plan", 4, 8.2, 180, 230, "#5a22f0"]] }],
    [5, "flash", "flips", { w: ["click.", "click.", "click.", ["click", "click"], "done."], pal: ["violet", "gold"], ac: [] }],
    [7, "zoom", "end", {}]]) || (fineAll(0, 8, "Q&A is in paid plans on Judge.me and Okendo. Video reviews start at $49.99 on Loox. All three also have free plans. " + D26), fineAll(8, 21, F30)),
  m10: () => FILM({ mu: { style: "glass", seed: 10 } }, [
    [8, "", "loop", { s: "parcel", w: [["orders in.", .1, 3.9, 180, 220], ["reviews out.", 4, 8.2, 190, 190, "#ffd36b"]] }],
    [8, "zoom", "mail", { it: "Headphones, 1 item", ask: "How do they<br>sound?", img: "phones", s: 440, y: 790, w: "loud and clear." }],
    [6, "circle", "ring", { w: ["photos", "videos", "stars"] }],
    [7, "out", "end", { w: "It asks, so you don't have to." }]]) || fineAll(8, 22, F30),
  m11: () => FILM({ mu: { style: "glass", seed: 11 } }, [
    [6, "", "loop", { s: "marble", w: [["watch", .1, 2.9, 1130, 260, "#ffffff", 0, 1], ["your orders", 3, 6.3, 1130, 180, "#ffffff", 0, 1]] }],
    [6, "cut", "loop", { s: "marble", off: 6, z: .05, w: [["turn", .1, 2.4, 1130, 260, "#ffffff", 0, 1], ["gold", 2.4, 6.3, 1100, 340, "#ffc23c", 1, 1]] }],
    [6, "zoom", "clip", { set: "P", map: [[0, 218], [5, 278], [6, 284]], w: [["they ship,", .3, 3, 260, 190], ["we ask.", 3, 6.3, 1420, 230, "#ffd36b", 1]], fine: "Sample review" }],
    [6, "whipR", "path", { pal: "gold", w: [["you", null, 170], ["pack", null, 260], ["the next", null, 170], ["box.", null, 300, "", 0, 1]], seed: 2 }],
    [7, "out", "end", {}]]) || fineAll(12, 24, F30),
  m12: () => FILM({ mu: { style: "phonk", seed: 12 } }, [
    [8, "", "loop", { s: "tunnel", w: [["go", .1, 1, 700, 430, "#ffffff", 0, 1], ["through", 1, 2, 740, 260, "#ffffff", 0, 1], ["your", 2, 3, 720, 380, "#ffffff", 0, 1], ["reviews", 3, 5, 740, 280, "#ffc23c", 0, 1], ["not past them", 5, 8.2, 770, 190, "#ffffff", 1, 1]] }],
    [8, "zoom", "morph", { w: [["summary", 560, "see it"], ["photo1", 520, "zoom in"], ["card3", 800, "read it"], ["card0", 560, "believe it"]] }],
    [6, "whipL", "flips", { w: [["every", "photo"], ["every", "video"], ["every", "star"], ["every", "word"], ["every", "widget"], "free."], ac: [5] }],
    [7, "out", "end", {}]]) || fineAll(16, 22, F30),
  m13: () => FILM({ mu: { style: "phonk", seed: 13 } }, [
    [4, "", "loop", { s: "press", w: [["more sales?", .1, 4.2, 175, 180]] }],
    [7, "flash", "prices", { top: "bigger bill.", w: [["Loox", "$49.99", "first 300 orders"], ["Loox", "+$50", "next 300 orders"], ["Loox", "+$50", "next 300 orders"]], st: 1.7, pal: "coral" }],
    [6, "whipU", "path", { pal: "black", w: [["we don't", null, 200], ["count", null, 260, "ac"], "/", ["your", null, 160], ["orders.", null, 270, "", 0, 1]], seed: 12 }],
    [6, "zoom", "count", { to: 25000, label: "still free.", top: "orders:", pal: "violet" }],
    [4, "cut", "loop", { s: "press", off: 4, w: [["make stars", .1, 4.2, 175, 190]] }],
    [7, "out", "end", {}]]) || (fineAll(4, 11, "Loox Convert: $49.99 a month covers 300 orders, then $50 per extra 300. Loox also has a free plan. " + D26), fineAll(11, 27, F30)),
  /* ---- the app itself ---- */
  m14: () => FILM({ mu: { style: "glass", seed: 14 } }, [
    [5, "", "path", { pal: "white", w: [["this is", null, 160], ["your page.", null, 230]], seed: 2, st: 1.6 }],
    [8, "whipL", "morph", { w: [["summary", 620, "the score"], ["photo0", 540, "the proof"], ["card2", 820, "the story"], ["card1", 560, "the photo"]] }],
    [6, "zoom", "clip", { set: "P", map: [[0, 74], [3, 104], [6, 132]], w: [["piece", .6, 3.4, 230, 230, "#ffffff", 0, 1], ["by piece", 1.2, 3.4, 420, 190, "#ffd36b", 1, 1]], fine: "Sample reviews" }],
    [5, "flash", "switches", { top: "put it", w: ["on product pages", "on your home page", "on its own page"], pal: "gold" }],
    [7, "out", "end", {}]]) || fineAll(19, 24, F30),
  m15: () => FILM({ mu: { style: "jersey", seed: 15 } }, [
    [5, "", "flips", { w: ["what size?", "is it heavy?", "what colour?", "will it fit?", ["hello?", "anyone?"]], pal: ["pink", "black"], ac: [4] }],
    [6, "whipU", "path", { pal: "white", w: [["answer it", null, 210], ["once.", null, 290, "ac", 1], "/", ["everyone", null, 200], ["sees it.", null, 230, "", 0, 1]], seed: 15 }],
    [6, "flash", "prices", { top: "Q&A elsewhere", w: [["Judge.me", "$15", "Awesome plan"], ["Okendo", "$119", "Growth plan"]], st: 2, pal: "coral" }],
    [5, "zoom", "count", { to: 0, pre: "$", label: "Q&A with us", top: "and here?", d: .6, pal: "violet" }],
    [7, "out", "end", {}]]) || (fineAll(11, 17, "First monthly plan with Q&A. Both also have free plans. " + D26), fineAll(17, 22, "In our free plan.")),
  m16: () => FILM({ mu: { style: "trap", seed: 16 } }, [
    [5, "", "path", { pal: "black", w: [["three stars.", null, 230, "ac"], ["ouch.", null, 300, "", 1]], seed: 16, st: 2 }],
    [6, "zoom", "morph", { w: [["card4", 860, "don't hide it"], ["card4", 620, "answer it"]], pal: "white" }],
    [6, "whipL", "path", { pal: "violet", w: [["say sorry.", null, 210], "/", ["fix it.", null, 260], "/", ["say it", null, 170], ["in public.", null, 230, "", 0, 1]], seed: 5 }],
    [5, "flash", "flips", { w: [["people", "trust"], ["a real", "3"], ["more than", "silence"], "replies: free"], pal: ["gold", "white"], ac: [] }],
    [7, "out", "end", { pal: "gold" }]]) || fineAll(17, 22, F30),
  m17: () => FILM({ mu: { style: "phonk", seed: 17 } }, [
    [5, "", "path", { pal: "white", w: [["switching", null, 220], ["review apps?", null, 200, "ac"]], seed: 17, st: 1.6 }],
    [7, "flash", "clip", { set: "D", map: [[0, 192], [5.4, 286], [7, 287]], w: [["bring every", 1.6, 7.3, 180, 170, "#ffffff", 0, 1], ["old review", 2.2, 7.3, 1420, 220, "#ffd36b", 1]], fine: "Sample reviews" }],
    [7, "whipU", "switches", { top: "coming from", w: ["Judge.me", "Loox", "Yotpo", "Stamped"], pal: "gold" }],
    [5, "zoom", "flips", { w: ["export", "drop it in", "done.", ["unlimited", "import"], "free."], ac: [4] }],
    [7, "out", "end", { w: "CSV import, in the free plan." }]]),
  m18: () => FILM({ mu: { style: "glass", seed: 18 } }, [
    [6, "", "collage", { img: "osoap", bw: 0, w: "smells great.", w2: "how would I know?", s: 760, y: 690, col: "#ffc23c", r: -40, r2: -12 }],
    [6, "whipL", "collage", { img: "phones", w: "sounds great.", w2: "does it?", s: 760, col: "#6d43ff", r: 30, r2: 5 }],
    [6, "whipL", "collage", { img: "tee", w: "fits great.", w2: "on who?", s: 520, y: 540, col: "#22b35e", r: -30, r2: -3 }],
    [6, "flash", "path", { pal: "violet", w: [["ask", null, 260], ["someone", null, 210], "/", ["who", null, 160], ["owns it.", null, 260, "", 0, 1]], seed: 18 }],
    [7, "zoom", "end", {}]]) || fineAll(18, 24, F30),
  m19: () => FILM({ mu: { style: "trap", seed: 19 } }, [
    [6, "", "path", { pal: "black", w: [["3 am.", null, 300, "ac"], "/", ["you're", null, 160], ["asleep.", null, 250, "", 1]], seed: 19 }],
    [7, "zoom", "clip", { set: "P", map: [[0, 218], [5.6, 280], [7, 285]], w: [["we're not.", .4, 7.3, 1450, 200, "", 0, 0, 1]], fine: "Sample review" }],
    [6, "whipR", "switches", { top: "while you sleep", w: ["Email sent", "Reminder sent", "Review in"], pal: "violet" }],
    [5, "flash", "flips", { w: ["morning.", ["new", "photo"], ["new", "review"], ["new", "sale?"], "maybe."], pal: ["gold", "white"], ac: [] }],
    [7, "out", "end", {}]]) || fineAll(13, 19, F30),
  m20: () => FILM({ mu: { style: "jersey", seed: 20 } }, [
    [5, "", "flips", { w: ["5.0", ["too", "perfect?"], "4.6", ["feels", "real."], "hm."], pal: ["black", "white"], ac: [2] }],
    [6, "zoom", "morph", { w: [["summary", 640, "bad ones too"], ["card4", 820, "keep them"]] }],
    [7, "whipL", "dots", { w: "sales by stars", w2: "best: 4.0 to 4.7", v: [.12, .2, .45, 1, .72], fine: "Sketch of the finding, not exact numbers. Spiegel Research Center, Northwestern University." }],
    [6, "flash", "path", { pal: "gold", w: [["honest", null, 260], ["beats", null, 170], ["perfect.", null, 270, "", 0, 1]], seed: 20 }],
    [7, "out", "end", {}]]),
  /* ---- who we are ---- */
  m21: () => FILM({ mu: { style: "phonk", seed: 21 } }, [
    [6, "", "path", { pal: "white", w: [["what's", null, 180], ["the catch?", null, 260, "ac", 1]], seed: 21, st: 1.4 }],
    [6, "zoom", "count", { to: 30, label: "review emails a day", top: "the free limit:", pal: "black" }],
    [6, "whipU", "path", { pal: "violet", w: [["and a small", null, 170], ["mark", null, 260], "/", ["on the widget.", null, 200, "", 0, 1]], seed: 6 }],
    [5, "flash", "flips", { w: ["that's it.", ["no", "order limit"], ["no", "card"], ["no", "timer"], "really."], ac: [4] }],
    [7, "out", "end", {}]]),
  m22: () => FILM({ mu: { style: "glass", seed: 22 } }, [
    [6, "", "prices", { top: "good apps.", w: [["Judge.me", "nice.", "Lots of features"], ["Loox", "nice.", "Lovely photos"], ["Junip", "nice.", "Clean design"]], st: 1.4, pal: "mint" }],
    [6, "whipL", "path", { pal: "white", w: [["honestly.", null, 230, "", 1], "/", ["try ours", null, 230], "/", ["next to them.", null, 220, "", 0, 1]], seed: 22 }],
    [6, "zoom", "clip", { set: "P", map: [[0, 4], [2.6, 32], [6, 64]], w: [["then decide", 1.4, 6.3, 240, 190, "#ffffff", 0, 1]], fine: "Sample reviews" }],
    [6, "circle", "search", { top: "it's free to look" }],
    [7, "out", "end", {}]]),
  m23: () => FILM({ mu: { style: "jersey", seed: 23 } }, [
    [6, "", "search", { pal: "violet", n: "free review app", top: "you typed", bt: "Install" }],
    [6, "zoom", "path", { pal: "white", w: [["free", null, 300, "ac"], ["until when?", null, 210], "/", ["until", null, 160], ["never.", null, 280, "", 0, 1]], seed: 23 }],
    [7, "flash", "clip", { set: "D", map: [[0, 14], [2.4, 48], [5, 100], [7, 140]], w: [["no trial", .6, 3.4, 250, 200, "#ffffff", 0, 1], ["no timer", 3.6, 7.3, 1430, 190, "", 0, 0, 1]], fine: "Sample reviews" }],
    [5, "whipR", "switches", { top: "forever in it", w: ["Reviews", "Q&A", "Replies"], pal: "gold" }],
    [7, "out", "end", {}]]) || fineAll(6, 24, F30),
  m24: () => FILM({ mu: { style: "trap", seed: 24 } }, [
    [6, "", "path", { pal: "gold", w: [["order", null, 200], ["fifty-one", null, 270], "/", ["changes", null, 170], ["everything.", null, 230, "", 0, 1]], seed: 24 }],
    [6, "flash", "count", { to: 50, label: "orders a month, then pay", top: "Okendo's free plan", pal: "coral" }],
    [6, "whipU", "count", { to: 500, label: "orders a month, then pay", top: "Loox's free plan", pal: "violet" }],
    [6, "whipU", "path", { pal: "white", w: [["ours?", null, 280], "/", ["we never", null, 180], ["counted.", null, 270, "ac", 1]], seed: 14 }],
    [7, "zoom", "end", {}]]) || (fineAll(6, 18, "Order limits of the free plans. " + D26), fineAll(18, 24, F30)),
  m25: () => FILM({ mu: { style: "glass", seed: 25 } }, [
    [7, "", "clip", { set: "P", map: [[0, 146], [2, 166], [7, 212]], w: [["pick a card", .8, 7.3, 260, 190, "#ffffff", 0, 1]], fine: "Sample reviews" }],
    [5, "flash", "flips", { w: [["your", "buyers"], ["their", "photos"], ["their", "words"], ["their", "stars"], "verified."], pal: ["violet", "white"], ac: [4] }],
    [7, "zoom", "clip", { set: "D", map: [[0, 150], [2.6, 192], [6.2, 284], [7, 287]], w: [["every star", 1.2, 2.7, 780, 210, "#120b26"], ["counts", 4.2, 7.3, 1400, 260, "#ffd36b", 1]] }],
    [7, "out", "end", {}]]),
  m26: () => FILM({ mu: { style: "phonk", seed: 26 } }, [
    [5, "", "flips", { w: ["screenshot", ["this", "review"], ["paste", "it"], ["crop", "it"], "stop."], ac: [4], pal: ["white", "black"] }],
    [7, "zoom", "clip", { set: "P", map: [[0, 74], [3, 104], [7, 134]], w: [["there's an app", .5, 3.9, 220, 170, "#ffffff", 0, 1], ["for that", 1.1, 7.3, 1450, 200, "", 0, 0, 1]], fine: "Sample reviews" }],
    [6, "whipL", "switches", { top: "it collects", w: ["Stars", "Photos", "Videos"], pal: "pink" }],
    [7, "zoom", "end", { pal: "pink" }]]) || fineAll(12, 18, F30),
  m27: () => FILM({ mu: { style: "jersey", seed: 27 } }, [
    [5, "", "dots", { w: "hey.", w2: "it's new here", v: [.3, .6, .4, .8, .5] }],
    [7, "zoom", "path", { pal: "violet", w: [["so nobody", null, 190], ["knows us", null, 220], "/", ["yet.", null, 300, "ac", 1]], seed: 27 }],
    [6, "circle", "path", { pal: "gold", w: [["break it.", null, 240], "/", ["roast it.", null, 240], "/", ["tell us.", null, 260, "", 0, 1]], seed: 28 }],
    [5, "flash", "flips", { w: [["we", "read"], ["we", "fix"], ["we", "build"], ["you", "win"], "deal?"], ac: [4] }],
    [7, "out", "end", { pal: "mint", w: "Comments open. Shopify App Store." }]]),
  /* ---- with a voice ---- */
  w01: () => VFILM("w01", { mu: { style: "glass", seed: 31, gain: .42 } }, [
    [1, "", "path", (B, t, d) => ({ pal: "white", seed: 31, w: sayw(t[0], d[0], [["somebody", 200], ["lands on", 160], "/", ["your page.", 230, "ac"]]) })],
    [1, "whipL", "path", (B, t, d) => ({ pal: "gold", seed: 4, w: sayw(t[0], d[0], [["they like it.", 210], "/", ["they really", 170], ["like it.", 250, "", 1]]) })],
    [1, "whipU", "collage", () => ({ img: "mug", w: "so they scroll", w2: "for the reviews", s: 640 })],
    [2, "whipU", "flips", () => ({ w: ["nothing.", ["no", "stars"], ["no", "photos"], ["not one", "word"]], pal: ["black", "white"], ac: [0] })],
    [2, "cut", "path", (B, t, d) => ({ pal: "black", seed: 9, w: sayw(t[0], d[0], [["so they leave.", 190]]).concat(["/"], sayw(t[1], d[1], [["not", 140], ["price.", 220], "/", ["silence.", 300, "ac", 1]])) })],
    [1, "zoom", "mail", () => ({ it: "Ceramic mug, 1 item", ask: "How was<br>your mug?", img: "mug", w: "we ask for you" }), 2],
    [1, "zoom", "end", () => ({}), 1.5]]) || fineAll(20, 60, F30),
  w02: () => VFILM("w02", { mu: { style: "phonk", seed: 32, gain: .4 } }, [
    [1, "", "path", (B, t, d) => ({ pal: "black", seed: 32, w: sayw(t[0], d[0], [["quick", 190], ["question.", 230, "ac"], "/", ["what does it", 160], ["cost", 260], "/", ["when you", 170], ["grow?", 300, "", 0, 1]]) })],
    [2, "flash", "prices", (B, t) => ({ top: "a month", w: [["Loox", "$49.99", "first 300 orders"], ["Loox", "+$50", "next 300 orders"], ["Loox", "+$50", "next 300 orders"]], st: (B - 2.4) / 3, pal: "coral" })],
    [1, "whipU", "path", (B, t, d) => ({ pal: "white", seed: 13, w: sayw(t[0], d[0], [["good", 200], ["month?", 230], "/", ["bigger", 200], ["bill.", 300, "ac", 1]]) })],
    [2, "zoom", "count", () => ({ to: 10000, top: "orders:", label: "same free plan", pal: "violet" })],
    [1, "out", "end", () => ({}), 3]]) || fineAll(8, 20, "Loox Convert: $49.99 a month covers 300 orders, then $50 per extra 300. Loox also has a free plan. " + D26),
  w03: () => VFILM("w03", { mu: { style: "trap", seed: 33, gain: .42 } }, [
    [1, "", "path", (B, t, d) => ({ pal: "black", seed: 33, w: sayw(t[0], d[0], [["we made a", 160], ["review app.", 210], "/", ["it has", 150], ["zero", 300, "ac"], ["reviews.", 220]]) })],
    [1, "cut", "flips", () => ({ w: ["yeah.", ["we", "know."]], pal: ["gold", "black"], ac: [] })],
    [2, "whipL", "path", (B, t, d) => ({ pal: "violet", seed: 7, w: sayw(t[0], d[0], [["here's", 160], ["the deal.", 230]]).concat(["/"], sayw(t[1], d[1], [["you try it.", 190], "/", ["what's", 150], ["annoying?", 250, "ac", 1]])) })],
    [1, "flash", "switches", () => ({ top: "then we", w: ["Fix it", "Or build it"], pal: "white" })],
    [1, "whipU", "path", (B, t, d) => ({ pal: "mint", seed: 21, w: sayw(t[0], d[0], [["tiny", 180], ["new team.", 220], "/", ["we read", 180], "/", ["every comment.", 220, "", 0, 1]]) })],
    [1, "zoom", "end", () => ({ w: "Be nice. Or don't." }), .5]]),
  w04: () => VFILM("w04", { mu: { style: "jersey", seed: 34, gain: .4 } }, [
    [1, "", "morph", () => ({ w: [["card4", 860, "three stars."]] })],
    [2, "whipL", "flips", () => ({ w: [["hide", "it?"], ["please", "don't."]], pal: ["coral", "black"], ac: [1] })],
    [1, "whipU", "path", (B, t, d) => ({ pal: "white", seed: 34, w: sayw(t[0], d[0], [["say sorry.", 210], "/", ["say what", 160], ["changed.", 230, "ac", 1], "/", ["leave it up.", 220, "", 0, 1]]) })],
    [2, "flash", "path", (B, t, d) => ({ pal: "violet", seed: 8, w: sayw(t[0], d[0], [["not looking", 170], ["for perfect.", 210]]).concat(["/"], sayw(t[1], d[1], [["a store", 170], "/", ["that answers.", 230, "", 0, 1]])) })],
    [1, "zoom", "end", () => ({ pal: "gold", w: "Replies are in the free plan." }), 1.5]]),
  w05: () => VFILM("w05", { mu: { style: "glass", seed: 35, gain: .42 } }, [
    [1, "", "path", (B, t, d) => ({ pal: "black", seed: 35, w: sayw(t[0], d[0], [["it's", 140], ["3 am.", 300, "ac"], "/", ["you're", 160], ["asleep.", 250, "", 1]]) })],
    [3, "zoom", "mail", (B) => ({ it: "Headphones, 1 item", ask: "How do they<br>sound?", img: "phones", s: 440, y: 790, w: "one tap." })],
    [1, "flash", "path", (B, t, d) => ({ pal: "gold", seed: 5, w: sayw(t[0], d[0], [["good", 220], ["morning.", 260, "", 1]]) })],
    [1, "whipU", "path", (B, t, d) => ({ pal: "white", seed: 6, w: sayw(t[0], d[0], [["you did", 180], "/", ["nothing.", 290, "ac"], "/", ["that's the point.", 190, "", 0, 1]]) })],
    [1, "out", "end", () => ({}), 1]]) || fineAll(8, 24, F30),
  w06: () => VFILM("w06", { mu: { style: "jersey", seed: 36, gain: .4 } }, [
    [1, "", "flips", () => ({ w: ["what size?", "is it heavy?", "will it fit?"], pal: ["pink", "black"], ac: [] })],
    [1, "whipU", "path", (B, t, d) => ({ pal: "white", seed: 36, w: sayw(t[0], d[0], [["no answer,", 210], "/", ["no sale.", 290, "ac"]]) })],
    [1, "flash", "prices", (B) => ({ top: "Q&A elsewhere", w: [["Judge.me", "$15", "Awesome plan"], ["Okendo", "$119", "Growth plan"]], st: (B - 1.4) / 2, pal: "coral" })],
    [1, "zoom", "count", () => ({ to: 0, pre: "$", label: "Q&A with us", d: .6, pal: "violet" })],
    [1, "whipU", "path", (B, t, d) => ({ pal: "mint", seed: 16, w: sayw(t[0], d[0], [["answer", 190], ["once.", 270], "/", ["everyone", 180], ["sees it.", 230, "", 0, 1]]) })],
    [1, "zoom", "end", () => ({}), .5]]) || fineAll(8, 16, "First monthly plan with Q&A. Both also have free plans. " + D26)
};
function fineAll(q0, q1, tx, dark) { var e = h('<div class="tag" style="z-index:70;top:1700px"><span style="display:inline-block;background:#120b26cc;color:#fff;border-radius:18px;padding:9px 20px 11px;max-width:900px">' + tx.replace(/&/g, "&amp;") + "</span></div>"); e.style.opacity = .92; show(e, q0 * b, q1 * b); }
