/** The four looks a merchant can pick for their storefront widgets. */
export const LOOKS = ["glass", "paper", "poster", "clean"] as const;
export type Look = (typeof LOOKS)[number];

/** What the theme blocks fall back to until a merchant picks one. */
export const DEFAULT_LOOK: Look = "glass";

export const isLook = (value: unknown): value is Look => LOOKS.includes(value as Look);

export const LOOK_INFO: Record<Look, { name: string; line: string }> = {
  glass: { name: "Liquid glass", line: "Clear panels over slow light" },
  paper: { name: "Paper", line: "Card stock, tape and photo prints" },
  poster: { name: "Poster", line: "Huge type, hard rules, solid blocks" },
  clean: { name: "Clean", line: "Quiet cards that follow your theme" },
};
