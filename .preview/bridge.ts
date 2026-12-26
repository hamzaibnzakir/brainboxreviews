import { picked } from "./data";
const theme = () => (globalThis as any).__theme as string[];
const bridge = {
  toast: { show: (m: string, o?: { isError?: boolean }) => dispatchEvent(new CustomEvent("toast", { detail: { m, e: o?.isError } })) },
  app: { extensions: async () => [{ type: "theme_app_extension", activations: ["brainbox-core", "product-reviews", "star-rating", "questions", "reviews-carousel"].map((handle) => ({ handle, status: theme().includes(handle) ? "active" : "available" })) }] },
  resourcePicker: async () => picked(),
};
export const useAppBridge = () => bridge;
