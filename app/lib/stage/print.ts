/** Prints the store's own reviews and photos onto the tiles of the card atlas. */
export interface StageReview {
  id: string;
  rating: number;
  title: string;
  body: string;
  author: string;
  photo?: string | null;
}

/** Where a tile starts, in tiles: eight prints, eight photos, then one tile of double size. */
export const spot = (n: number): [number, number] => (n > 15 ? [0, 3] : n > 11 ? [2 + (n % 2), 3 + ((n - 12) >> 1)] : [n % 4, n >> 2]);

const FONT = "Inter, -apple-system, 'Segoe UI', Arial, sans-serif";
function sheet(w: number, h: number, fill: string) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.fillStyle = fill;
  x.fillRect(0, 0, w, h);
  return { c, x };
}
function starAt(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const q = k % 2 ? r * 0.48 : r;
    x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
  }
  x.closePath();
  x.fill();
}
/** Writes text over a few lines and ends it with "…" when there is more. */
function write(x: CanvasRenderingContext2D, text: string, left: number, top: number, width: number, lines: number, leading: number) {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  let row = 0;
  for (let i = 0; i < words.length && row < lines; row++) {
    let line = words[i++];
    while (i < words.length && x.measureText(`${line} ${words[i]}`).width <= width) line += ` ${words[i++]}`;
    if (row === lines - 1 && i < words.length) line += "…";
    while (line.length > 1 && x.measureText(line).width > width) line = `${line.slice(0, -2)}…`;
    x.fillText(line, left, top + row * leading);
  }
  return row;
}

/**
 * A small print. It is seen at about 30 pixels wide, so the type is big. Red is text, blue the
 * avatar and green five stars; the shader lights as many as the review's own rating.
 */
export function drawPrint(r: StageReview | null, w: number, h: number) {
  const { c, x } = sheet(w, h, "#000");
  const u = w / 512;
  x.globalCompositeOperation = "lighter";
  x.fillStyle = "#0f0";
  for (let s = 0; s < 5; s++) starAt(x, (63 + s * 64) * u, 70 * u, 31 * u);
  if (!r) {
    x.fillStyle = "rgb(170,0,0)";
    for (const [y, l] of [[138, 380], [196, 430], [254, 300]]) x.fillRect(38 * u, y * u, l * u, 22 * u);
    return c;
  }
  x.fillStyle = "#f00";
  x.font = `750 ${50 * u}px ${FONT}`;
  write(x, r.title || r.body, 36 * u, 166 * u, 440 * u, 1, 0);
  x.font = `500 ${35 * u}px ${FONT}`;
  write(x, r.body || r.title, 36 * u, 218 * u, 440 * u, 2, 45 * u);
  x.fillStyle = "#00f";
  x.beginPath();
  x.arc(54 * u, 304 * u, 18 * u, 0, 7);
  x.fill();
  x.fillStyle = "rgb(200,0,0)";
  x.font = `650 ${29 * u}px ${FONT}`;
  write(x, r.author, 86 * u, 314 * u, 380 * u, 1, 0);
  return c;
}

function cover(x: CanvasRenderingContext2D, img: HTMLImageElement, l: number, t: number, w: number, h: number) {
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  x.drawImage(img, (img.naturalWidth - w / k) / 2, (img.naturalHeight - h / k) / 2, w / k, h / k, l, t, w, h);
}

/** A review with a photo is hung in the star as the photo itself, with a white print border. */
export function drawPhoto(img: HTMLImageElement, w: number, h: number) {
  const { c, x } = sheet(w, h, "#fffaf0");
  cover(x, img, w * 0.03, w * 0.03, w * 0.94, h - w * 0.06);
  return c;
}

/** The opened card, in full colour. Empty until its review has loaded. */
export function drawCard(r: StageReview | null, w: number, h: number, img?: HTMLImageElement) {
  const { c, x } = sheet(w, h, "#fdfaf3");
  const u = w / 512;
  if (!r) {
    x.fillStyle = "#e9e2ee";
    for (const [y, l] of [[44, 190], [100, 330], [146, 420], [178, 400], [210, 250]]) x.fillRect(36 * u, y * u, l * u, 14 * u);
    return c;
  }
  const side = img ? 168 * u : 0;
  if (img) cover(x, img, w - side, 0, side, h);
  const room = w - side - 64 * u;
  for (let s = 0; s < 5; s++) {
    x.fillStyle = s < r.rating ? "#f0a01c" : "#e4dcec";
    starAt(x, (47 + s * 31) * u, 52 * u, 14.5 * u);
  }
  x.fillStyle = "#17103a";
  x.font = `700 ${27 * u}px ${FONT}`;
  const top = r.title ? 78 + write(x, r.title, 34 * u, 106 * u, room, 2, 32 * u) * 32 : 78;
  x.fillStyle = "#3b3357";
  x.font = `450 ${20.5 * u}px ${FONT}`;
  write(x, r.body, 34 * u, (top + 30) * u, room, top > 120 ? 4 : 5, 28 * u);
  x.fillStyle = "#6a6284";
  x.font = `650 ${18 * u}px ${FONT}`;
  write(x, r.author, 34 * u, 312 * u, room, 1, 0);
  return c;
}
