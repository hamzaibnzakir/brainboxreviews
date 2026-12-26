import { useEffect, useRef } from "react";
import css from "../../extensions/brainbox-reviews/assets/brainbox.css?raw";
import { answer, previewPage, type PageOptions, type ThemeFiles } from "../lib/widget-preview";

const byName = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([path, value]) => [path.split("/").pop()!.replace(".liquid", ""), value]));

// The storefront's own files. Assets keep their own address, so widgets can load their extras too.
const assets = byName(import.meta.glob<string>("../../extensions/brainbox-reviews/assets/*", { query: "?url", import: "default", eager: true }));
const files: ThemeFiles = {
  css,
  blocks: byName(import.meta.glob<string>("../../extensions/brainbox-reviews/blocks/*.liquid", { query: "?raw", import: "default", eager: true })),
  snippets: byName(import.meta.glob<string>("../../extensions/brainbox-reviews/snippets/*.liquid", { query: "?raw", import: "default", eager: true })),
  asset: (name) => (assets[name] ? new URL(assets[name], window.location.href).href : ""),
};

interface WidgetFrameProps {
  /** Read once, when the frame mounts. Give the frame a new `key` to show another page. */
  page: PageOptions;
  title: string;
  width: number;
  height: number;
  scale: number;
  onReady?: (view: Window) => void;
}

/**
 * The storefront's own CSS and JavaScript running in a same-origin frame. The page is written with
 * srcdoc and the script is a normal file, so no inline script is needed. Requests are answered
 * here, links stay put.
 */
export function WidgetFrame({ page, title, width, height, scale, onReady }: WidgetFrameProps) {
  const ref = useRef<HTMLIFrameElement>(null);
  const first = useRef({ page, onReady });

  useEffect(() => {
    first.current.onReady = onReady;
  }, [onReady]);

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const { page: now } = first.current;
    let timer = 0;
    const start = () => {
      const view = frame.contentWindow as (Window & typeof globalThis) | null;
      const doc = frame.contentDocument;
      if (!view || !doc?.querySelector("[data-bb-i18n]")) return;
      let answered = 0;
      view.fetch = async (input, init) => {
        answered = Date.now();
        const address = typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url;
        return new Response(JSON.stringify(answer(now.feed, address, init?.method)), { headers: { "Content-Type": "application/json" } });
      };
      doc.addEventListener(
        "click",
        (e) => {
          const link = (e.target as Element).closest?.("a[href]");
          if (!link) return;
          e.preventDefault();
          const to = link.getAttribute("href") ?? "";
          if (to.length > 1 && to.startsWith("#")) doc.getElementById(to.slice(1))?.scrollIntoView({ behavior: "smooth" });
        },
        true,
      );
      const script = doc.createElement("script");
      script.src = files.asset("brainbox.js");
      doc.body.appendChild(script);
      // The widgets have no "done" event: they are up shortly after their first request is answered.
      const began = Date.now();
      const look = () => {
        const now = Date.now();
        if ((answered && now - answered > 90) || now - began > 3000) first.current.onReady?.(view);
        else timer = window.setTimeout(look, 40);
      };
      timer = window.setTimeout(look, 40);
    };
    frame.addEventListener("load", start);
    frame.srcdoc = previewPage(now, files);
    return () => {
      clearTimeout(timer);
      frame.removeEventListener("load", start);
    };
  }, []);

  return <iframe ref={ref} title={title} style={{ width, height, transform: `scale(${scale})` }} />;
}
