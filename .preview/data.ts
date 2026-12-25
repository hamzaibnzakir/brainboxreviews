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
export const db = { reviews: [] as R[], plan: "free", theme: [] as string[], sent: 212, scheduled: 18, today: 12, jobs: [] as any[], requests: [] as any[], questions: 2 };
export function fill(full: boolean) {
  n = 0;
  if (!full) Object.assign(db, { reviews: [], theme: ["brainbox-core"], sent: 0, scheduled: 0, today: 0, jobs: [], requests: [], questions: 0 });
  else {
    const seeds = Array.from({ length: 128 }, (_, i) => make(pool[(i * 7) % pool.length], "published", (i * 0.72 + 1.1 + Math.sin(i * 1.9) * 0.9) * day));
    Object.assign(db, {
      reviews: [...pending.map((s, i) => make(s, "pending", (i * 0.8 + 0.02) * day)), ...seeds].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
      theme: ["brainbox-core", "product-reviews", "star-rating"], sent: 212, scheduled: 18, today: 12, questions: 2,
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
