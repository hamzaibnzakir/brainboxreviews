import { defineConfig } from "vite";
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname);
const ext = path.resolve(root, "../extensions/brainbox-reviews/assets");
/** Replaces server-only imports with an inert stand-in, so the real route files run in a browser. */
const stubServer = {
  name: "stub-server", enforce: "pre",
  transform(code, id) {
    if (!id.startsWith(path.resolve(root, "../app") + path.sep)) return;
    return code.replace(/import\s+([^;]*?)\s+from\s+"([^"]+)";/g, (all, what, from) => {
      if (!/\.server$|shopify-app-react-router\/server|@prisma\/client/.test(from)) return all;
      if (/^type\s/.test(what)) return "";
      const out = [];
      const named = /\{([\s\S]*)\}/.exec(what);
      const def = what.replace(/\{[\s\S]*\}/, "").replace(",", "").trim();
      if (def) out.push(`const ${def} = globalThis.__stub;`);
      if (named) for (const n of named[1].split(",").map((x) => x.trim()).filter((x) => x && !x.startsWith("type "))) out.push(`const ${n} = globalThis.__stub;`);
      return out.join(" ");
    });
  },
};
/** The storefront extension's assets, served unbundled from one folder, as on Shopify's CDN. */
const extAssets = {
  name: "ext-assets",
  closeBundle() { fs.cpSync(ext, path.join(root, "dist/ext"), { recursive: true }); fs.copyFileSync(path.resolve(root, "../public/email-mark.png"), path.join(root, "dist/email-mark.png")); },
};
const pages = fs.readdirSync(root).filter((f) => f.endsWith(".html"));
export default defineConfig({
  root, base: process.env.PREVIEW_BASE ?? "./", publicDir: path.join(root, "public"),
  plugins: [stubServer, extAssets],
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@shopify/app-bridge-react": path.join(root, "bridge.ts") } },
  define: { "process.env.SHOPIFY_API_KEY": '""' },
  build: { outDir: path.join(root, "dist"), emptyOutDir: true, assetsInlineLimit: 0, rollupOptions: { input: Object.fromEntries(pages.map((f) => [f.replace(".html", ""), path.join(root, f)])) } },
});
