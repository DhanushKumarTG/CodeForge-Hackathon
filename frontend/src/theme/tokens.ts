/**
 * The single source of design values for every MUI screen. Nothing else in the app should hold a
 * colour, radius or font. Values mirror the landing page tokens in styles.css, so the two never drift.
 */
export type Mode = "dark" | "light";

export interface Tokens {
  background: string;
  surface: string;
  elevated: string;
  foreground: string;
  muted: string;
  border: string;
  primary: string;
  primaryText: string; // primary used as text or an icon on the page background
  onPrimary: string;
  /** MetaMate AI: everything the agent says or does. */
  ai: string;
  aiText: string;
  /** Your human teammates: everything a person says or does. */
  human: string;
  humanText: string;
  violet: string;
  orange: string;
  pink: string;
  blue: string;
  success: string;
  warning: string;
  error: string;
}

export const TOKENS: Record<Mode, Tokens> = {
  dark: {
    background: "#101010",
    surface: "#1a1a1a",
    elevated: "#232323",
    foreground: "#f6f4ef",
    muted: "#a0a0a0",
    border: "#333333",
    primary: "#c6f432",
    primaryText: "#c6f432",
    onPrimary: "#101010",
    ai: "#9b7bf5",
    aiText: "#b9a2ff",
    human: "#c6f432",
    humanText: "#c6f432",
    violet: "#9b7bf5",
    orange: "#f2733f",
    pink: "#f3a7d3",
    blue: "#5b7bff",
    success: "#5fd38d",
    warning: "#f5b041",
    error: "#f28b7d",
  },
  light: {
    background: "#fbfaf7",
    surface: "#f3f2ee",
    elevated: "#ffffff",
    foreground: "#1a1a1a",
    muted: "#666666",
    border: "#e2dfd8",
    primary: "#6aa621",
    primaryText: "#3f6b12",
    onPrimary: "#101010",
    ai: "#7a52e0",
    aiText: "#6038c8",
    human: "#6aa621",
    humanText: "#3f6b12",
    violet: "#7a52e0",
    orange: "#d9561f",
    pink: "#d9669f",
    blue: "#3558e8",
    success: "#1f8a4c",
    warning: "#b86e00",
    error: "#c9382a",
  },
};

/** One small corner radius for the whole app. MUI multiplies it for sx values (borderRadius: 2 = 12px). */
export const RADIUS = 6;
export const FONT_SANS = '"Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
export const DRAWER_WIDTH = 264;
