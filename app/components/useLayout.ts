import { useEffect, useLayoutEffect } from "react";

/** useLayoutEffect in the browser. On the server, where neither runs, it avoids React's warning. */
export const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
