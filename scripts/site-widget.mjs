// The website's demo runs the same files that stores get. This copies them from the theme extension,
// with the shopper texts in every language. Run it after changing a widget: node scripts/site-widget.mjs
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, ".."), from = path.join(root, "extensions/brainbox-reviews"), to = path.join(root, "landing/widget");
export const FILES = ["brainbox.css", "brainbox.js", "bb-write.css", "bb-write.js", "bb-carousel.css", "bb-carousel.js", "bb-show.js"];
export function texts() {
  const keys = [...fs.readFileSync(path.join(from, "snippets/bb-i18n.liquid"), "utf8").matchAll(/"(\w+)":\{\{ 'brainbox\.(\w+)' \| t/g)].map((m) => [m[1], m[2]]);
  const all = {};
  for (const file of fs.readdirSync(path.join(from, "locales")).filter((f) => !f.includes("schema"))) {
    const words = JSON.parse(fs.readFileSync(path.join(from, "locales", file), "utf8")).brainbox;
    all[file.replace(".default", "").replace(".json", "")] = Object.fromEntries(keys.map(([k, name]) => [k, words[name]]));
  }
  return JSON.stringify(all);
}
if (process.argv[1] === import.meta.filename) {
  for (const f of FILES) fs.copyFileSync(path.join(from, "assets", f), path.join(to, f));
  fs.writeFileSync(path.join(to, "i18n.json"), texts());
  console.log(FILES.length + 1, "files copied to landing/widget");
}
