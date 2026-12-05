// Packs chrome-extension/ into public/brainbox-extension.zip, pointing it at
// this deployment's app URL (SHOPIFY_APP_URL), so merchants can download it
// from the app's Import page and use "Load unpacked".
// With --store it writes chrome-web-store.zip instead: files at the zip root, as the Chrome Web Store requires.
import AdmZip from "adm-zip";
import fs from "node:fs";
import path from "node:path";

const DEFAULT = "https://app.reviews.brainboxecomlab.com";
const appUrl = (process.env.SHOPIFY_APP_URL || DEFAULT).replace(/\/+$/, "");
const src = path.resolve("chrome-extension");
const store = process.argv.includes("--store");
const out = path.resolve(store ? "chrome-web-store.zip" : "public/brainbox-extension.zip");
const zip = new AdmZip();

for (const file of fs.readdirSync(src, { recursive: true })) {
  const full = path.join(src, file);
  if (fs.statSync(full).isDirectory()) continue;
  let data = fs.readFileSync(full);
  if (/\.(js|json)$/.test(file)) data = Buffer.from(data.toString("utf8").replaceAll(DEFAULT, appUrl));
  zip.addFile(store ? file : path.join("brainbox-importer", file), data);
}
fs.mkdirSync(path.dirname(out), { recursive: true });
zip.writeZip(out);
console.log(`Built ${out} for ${appUrl}`);
