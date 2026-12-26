export const pic = (n: string) => new URL(`${import.meta.env.BASE_URL}shots/${n}.webp`, document.baseURI).href;
export interface R { id: string; rating: number; title: string; body: string; author: string; product: string; status: string; featured: boolean; verified: boolean; source: string; photos: string[]; reply: string | null; createdAt: string; }
const day = 86400e3;
const mug = "Dusk Mug", apron = "Linen Apron", candle = "Cedar Candle", board = "Oak Board";
type Seed = [number, string, string, string, string, string[]?, string?];
const pending: Seed[] = [
  [5, "Bought it twice", "One for home and one for my desk at work. The colour is even deeper in person, and it survives the office dishwasher.", "Tunde A.", mug, ["pair", "window"]],
  [5, "Morning coffee, sorted", "Good weight, comfortable handle. It keeps coffee warm long enough for me to forget about it and still come back to something drinkable.", "Lena P.", mug, ["window"]],
  [3, "Nice mug, dented box", "The mug itself is fine but the box was crushed on one side. I was going to give it as a gift, so that was a bit awkward.", "Brian S.", mug],
  [5, "Lives next to my book", "I read most nights and this has become part of the routine.", "Aisha K.", mug, ["night"]],
  [2, "Too long for me", "I'm 160 cm and had to fold the top over twice. The fabric is lovely though, I just wish there was a shorter size.", "Sofia M.", apron],
];
const pool: Seed[] = [
  [5, "Exactly as pictured", "Arrived two days early and looks just like the photos.", "Marco R.", mug, ["product"]],
  [4, "Darker than on screen", "Still really like it. Just know it's a proper deep violet.", "Yuki O.", mug, undefined, "Thanks Yuki. That's fair, we've added a daylight photo to the page."],
  [5, "Great pockets", "Deep enough for a phone and a tea towel, which is all I ever wanted from an apron.", "Hana S.", apron],
  [5, "Smells like a forest", "Burns evenly and lasted me about six weeks of evenings.", "Jonas V.", candle],
  [5, "", "Got it as a gift for my sister and she asked where it was from. Ordering another.", "Ngozi E.", mug, ["pair"]],
  [4, "Solid board", "Heavy in a good way. Needs oiling more often than I expected.", "Paul D.", board],
  [5, "Second candle already", "The scent is there without taking over the room.", "Mei L.", candle],
  [3, "Subtle", "Nice scent but too light for a big living room.", "Oskar N.", candle, undefined, "Thank you Oskar. For bigger rooms the large size works better."],
  [5, "Washes well", "Been through the machine ten times and it keeps getting softer.", "Priya T.", apron],
  [5, "Lovely thing", "You can tell somebody cared about how the handle feels.", "Dele O.", mug, ["night"]],
  [4, "Good value", "Runs slightly small but the quality is there.", "Kim L.", apron],
  [5, "Kitchen favourite", "Everyone who comes over picks it up and asks about it.", "Clara W.", board],
];
let n = 0;
const make = (s: Seed, status: string, age: number): R => ({ id: `r${n++}`, rating: s[0], title: s[1], body: s[2], author: s[3], product: s[4], photos: (s[5] ?? []).map(pic), reply: s[6] ?? null, status, featured: n % 17 === 0, verified: n % 6 !== 0, source: n % 6 === 0 ? "CSV" : n % 3 ? "Review request email" : "Website", createdAt: new Date(Date.now() - age).toISOString() });
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
const asked = () => [
  { id: "k1", body: "Is the glaze safe for the dishwasher, or should I wash it by hand?", answer: null, asker: "Maya R.", email: "maya@example.com", product: mug, status: "pending", createdAt: hoursAgo(3) },
  { id: "k2", body: "How long is the apron from the neck to the hem?", answer: null, asker: "Tom B.", email: null, product: apron, status: "pending", createdAt: hoursAgo(20) },
  { id: "k3", body: "Does the scent fill a larger room, about 30 square metres?", answer: null, asker: "Ines F.", email: "ines@example.com", product: candle, status: "published", createdAt: hoursAgo(50) },
  { id: "k4", body: "What oil do you recommend for the board?", answer: "Any food-safe mineral oil works. Once a month is enough, a little more often in winter.", asker: "Paul D.", email: null, product: board, status: "published", createdAt: hoursAgo(130) },
  { id: "k5", body: "Do you ship the candle in summer?", answer: "Yes. From June to August it travels with a cool pack.", asker: "Lena P.", email: null, product: candle, status: "published", createdAt: hoursAgo(300) },
  { id: "k6", body: "asdf", answer: null, asker: "x", email: null, product: mug, status: "rejected", createdAt: hoursAgo(320) },
] as Array<{ id: string; body: string; answer: string | null; asker: string; email: string | null; product: string; status: string; createdAt: string }>;
const products = [["1", mug], ["2", "Dawn Mug"], ["3", "Midnight Mug"], ["4", apron], ["5", candle], ["6", board]].map(([id, title]) => ({ id, title, handle: title.toLowerCase().replace(/ /g, "-") }));
export const picked = () => products.slice(0, 3).map((p) => ({ ...p, id: `gid://shopify/Product/${p.id}` }));
const settings = {
  shopName: "Dusk & Co", shopEmail: "hello@duskandco.example", currencyCode: "USD", autoPublish: true, autoPublishMinRating: 4, profanityFilter: true, requestsEnabled: true, requestDelayDays: 7, reminderEnabled: true, reminderDelayDays: 7,
  emailSenderName: "", emailReplyTo: "", emailSubject: "How did you like your order from {shop_name}?", emailHeading: "We'd love your feedback", emailBody: "Hi {customer_name}, thanks for shopping with {shop_name}! Could you take a moment to review what you bought? It really helps us and other shoppers.",
  alertsEnabled: true, alertEmail: "", alertMaxRating: 3, alertOnQuestion: true, qaEnabled: true, qaAutoPublish: false, starColor: "#FFB400", accentColor: "#111111", widgetHeading: "Customer Reviews", reviewsPerPage: 5, checkoutPrompt: true, aiSummaries: true,
};
export const db = {
  settings: { ...settings } as Record<string, any>, qs: asked(), groups: [] as any[], ints: { feed: null as any, klaviyo: false, channel: "brainbox", webhook: "" },
  get questions() { return this.qs.filter((q) => !q.answer && q.status !== "rejected").length; }, reviews: [] as R[], plan: "free", look: null as string | null, theme: [] as string[], sent: 212, scheduled: 18, today: 12, jobs: [] as any[], requests: [] as any[] };
export function fill(full: boolean) {
  n = 0;
  if (!full) Object.assign(db, { reviews: [], theme: ["brainbox-core"], sent: 0, scheduled: 0, today: 0, jobs: [], requests: [], qs: [], groups: [], ints: { feed: null, klaviyo: false, channel: "brainbox", webhook: "" } });
  else {
    const seeds = Array.from({ length: 128 }, (_, i) => make(pool[(i * 7) % pool.length], "published", (i * 0.72 + 1.1 + Math.sin(i * 1.9) * 0.9) * day));
    Object.assign(db, {
      reviews: [...pending.map((s, i) => make(s, "pending", (i * 0.8 + 0.02) * day)), ...seeds].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
      theme: ["brainbox-core", "product-reviews", "star-rating"], sent: 212, scheduled: 18, today: 12, qs: asked(),
      groups: [{ id: "g1", name: "Evening mugs", products: products.slice(0, 3), reviews: 64 }, { id: "g2", name: "Kitchen set", products: [products[3], products[5]], reviews: 31 }], ints: { feed: { url: "https://example.com/feed/8f2c.xml", reviews: 128 }, klaviyo: true, channel: "brainbox", webhook: "" },
      jobs: [{ id: "j1", type: "csv", status: "done", product: null, url: null, imported: 96, skipped: 4, total: 100, error: null, createdAt: new Date(Date.now() - 41 * day).toISOString() }],
      requests: ["scheduled", "scheduled", "sent", "completed", "sent", "completed", "completed", "sent", "skipped", "completed", "sent", "completed"].map((status, i) => ({ id: `q${i}`, order: `#${1284 - i}`, customer: ["Tunde A.", "Lena P.", "Sofia M.", "Aisha K.", "Paul D.", "Hana S."][i % 6], email: "", products: [mug, apron, candle, board][i % 4], status, sendAt: new Date(Date.now() + (3 - i) * day).toISOString(), sentAt: i < 2 ? null : new Date(Date.now() - i * day).toISOString(), error: null })),
    });
  }
}
export const arrivals: Seed[] = [
  [5, "Even better in person", "The photos don't do the glaze justice. Very happy with it.", "Ifeoma C.", mug, ["window"]],
  [5, "Fast and well packed", "Came in a proper box with no plastic at all.", "Luca B.", candle],
  [4, "Beautiful board", "Smaller than I pictured but beautifully finished.", "Anna K.", board],
];
export const arrive = (i: number) => { const r = make(arrivals[i % arrivals.length], "published", 0); r.id = `new${Date.now()}`; db.reviews.unshift(r); };
fill(true);

const askedAt = new Date(Date.now() - 9 * day).toISOString();
/** What app/models/widgets.server.ts previewFeed() returns, from the sample reviews. */
export function widgetFeed() {
  const pub = db.reviews.filter((r) => r.status === "published").map((r, i) => ({ id: r.id, rating: r.rating, title: r.title || null, body: r.body, author: r.author, country: null, verified: r.verified, featured: r.featured, reply: r.reply, helpful: (i * 5) % 9, answers: {}, productTitle: r.product, productHandle: r.product.toLowerCase().replace(/\W+/g, "-"), createdAt: r.createdAt, media: r.photos.map((url) => ({ type: "image", url, thumb: null })) }));
  const sum = (l: typeof pub) => { const d: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; l.forEach((r) => d[r.rating]++); return { count: l.length, average: l.length ? Math.round((l.reduce((t, r) => t + r.rating, 0) / l.length) * 10) / 10 : 0, distribution: d, verifiedPercent: l.length ? Math.round((l.filter((r) => r.verified).length / l.length) * 100) : 0 }; };
  const own = pub.filter((r) => r.productTitle === mug);
  const best = pub.filter((r) => r.rating >= 4).filter((r, i, l) => l.findIndex((x) => x.body === r.body) === i).slice(0, 12);
  return { example: false, shopName: "Dusk & Daughters", product: { id: "1", title: mug, handle: "dusk-mug", image: pic("product"), price: "£24.00" }, config: { questions: [], watermark: db.plan !== "pro", qaEnabled: true, reward: null }, own: { summary: sum(own), reviews: own.slice(0, 48) }, store: { summary: sum(pub), best }, questions: pub.length ? [{ id: "q1", body: "Does it fit under a normal coffee machine?", author: "Ade B.", createdAt: askedAt, answer: "Yes. It's 9.5 cm tall, so it fits under most of them." }] : [] };
}
