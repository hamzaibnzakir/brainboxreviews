import { useCallback, useEffect, useState } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";

export interface ThemeStatus {
  /** True until the first check has finished. */
  loading: boolean;
  /** Block handle -> true when the block or embed is live on the published theme. */
  active: Record<string, boolean>;
  /** The status could not be read (older admin, network). Steps then rely on the merchant. */
  unavailable: boolean;
}

interface ThemeBlockActivation {
  handle: string;
  status: "active" | "available" | "unavailable";
}
interface ExtensionInfo {
  type: string;
  activations?: ThemeBlockActivation[];
}

/**
 * Which BrainBox theme blocks are live on the store's published theme, via App Bridge
 * `shopify.app.extensions()` (no extra access scope needed). Re-checks when the merchant
 * comes back to this tab, for example after saving in the theme editor.
 */
export function useThemeStatus() {
  const shopify = useAppBridge();
  const [status, setStatus] = useState<ThemeStatus>({ loading: true, active: {}, unavailable: false });

  const check = useCallback(async () => {
    try {
      const app = (shopify as unknown as { app?: { extensions?: () => Promise<ExtensionInfo[]> } }).app;
      if (!app?.extensions) throw new Error("extensions() not available");
      const extensions = await app.extensions();
      const active: Record<string, boolean> = {};
      for (const ext of extensions) {
        if (ext.type !== "theme_app_extension") continue;
        for (const block of ext.activations ?? []) active[block.handle] = block.status === "active";
      }
      setStatus({ loading: false, active, unavailable: false });
    } catch {
      setStatus((s) => ({ ...s, loading: false, unavailable: true }));
    }
  }, [shopify]);

  useEffect(() => {
    // First check runs after mount so the effect itself never sets state synchronously.
    const first = setTimeout(() => void check(), 0);
    const onReturn = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [check]);

  return { ...status, refresh: check };
}
