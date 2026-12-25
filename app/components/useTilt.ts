import { useEffect, useRef } from "react";

/**
 * Tilts elements marked [data-tilt] inside the returned container towards the pointer.
 * Sets --rx, --ry (degrees) and --gx, --gy (glare position); the CSS does the rest.
 */
export function useTilt<T extends HTMLElement>(max = 7) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(hover: hover)").matches) return;
    let current: HTMLElement | null = null;
    const reset = () => {
      if (!current) return;
      for (const v of ["--rx", "--ry"]) current.style.setProperty(v, "0deg");
      current = null;
    };
    const move = (e: PointerEvent) => {
      const el = (e.target as Element).closest<HTMLElement>("[data-tilt]");
      if (el !== current) reset();
      if (!el || !root.contains(el)) return;
      current = el;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${((0.5 - y) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`);
      el.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`);
    };
    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerleave", reset);
    return () => {
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", reset);
    };
  }, [max]);
  return ref;
}
