/**
 * The single source of design values for every MUI screen. Nothing else in the app should hold a
 * colour, radius or font. Values mirror the landing page tokens in styles.css, so the two never drift.
 */
/** Light or dark: decides the MUI palette mode, `color-scheme`, scrollbars and form controls. */
export type Mode = "dark" | "light";
export type ThemeId =
  "dark" | "light" | "midnight" | "forest" | "ocean" | "sunset" | "luxe" | "contrast";

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  description: string;
  scheme: Mode;
}

/**
 * Every theme the app offers, in the order the picker shows them. To add one: add it here, give it
 * tokens below, and nothing else needs touching: the MUI theme, the landing-page CSS variables, the
 * saved-theme script and the picker are all built from these two tables.
 */
export const THEMES: readonly ThemeMeta[] = [
  { id: "dark", label: "Dark", description: "The MetaMate default", scheme: "dark" },
  { id: "light", label: "Light", description: "Clean and bright", scheme: "light" },
  { id: "midnight", label: "Midnight", description: "Deep blue, easy at night", scheme: "dark" },
  { id: "forest", label: "Forest", description: "Calm green on charcoal", scheme: "dark" },
  { id: "ocean", label: "Ocean", description: "Cool, airy and light", scheme: "light" },
  { id: "sunset", label: "Sunset", description: "Warm paper with coral", scheme: "light" },
  { id: "luxe", label: "Luxe", description: "Obsidian black with champagne gold", scheme: "dark" },
  {
    id: "contrast",
    label: "High contrast",
    description: "Maximum legibility (WCAG AAA)",
    scheme: "dark",
  },
];
export const DEFAULT_THEME: ThemeId = "dark";
export const isThemeId = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v);
export const schemeOf = (id: ThemeId): Mode => THEMES.find((t) => t.id === id)?.scheme ?? "dark";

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

export const TOKENS: Record<ThemeId, Tokens> = {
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
  midnight: {
    background: "#0b1020",
    surface: "#121a30",
    elevated: "#1a2442",
    foreground: "#e8ecfb",
    muted: "#94a0c4",
    border: "#26335a",
    primary: "#5ea1ff",
    primaryText: "#8bbcff",
    onPrimary: "#07142b",
    ai: "#b08cff",
    aiText: "#c9b0ff",
    human: "#4fd1c5",
    humanText: "#4fd1c5",
    violet: "#b08cff",
    orange: "#ff9a5c",
    pink: "#ff8fc7",
    blue: "#5ea1ff",
    success: "#4fd18b",
    warning: "#f5b041",
    error: "#ff8a80",
  },
  forest: {
    background: "#0c1410",
    surface: "#121d17",
    elevated: "#192a21",
    foreground: "#eaf3ec",
    muted: "#96ab9d",
    border: "#253a2d",
    primary: "#3ddc97",
    primaryText: "#3ddc97",
    onPrimary: "#07160f",
    ai: "#a78bfa",
    aiText: "#c4b5fd",
    human: "#f4c95d",
    humanText: "#f4c95d",
    violet: "#a78bfa",
    orange: "#f59e5b",
    pink: "#f0a0c8",
    blue: "#6aa8ff",
    success: "#3ddc97",
    warning: "#f4c95d",
    error: "#f28b7d",
  },
  ocean: {
    background: "#f4f8fb",
    surface: "#eaf1f7",
    elevated: "#ffffff",
    foreground: "#0f2233",
    muted: "#566b7d",
    border: "#d3e0ea",
    primary: "#0b7fab",
    primaryText: "#07688c",
    onPrimary: "#ffffff",
    ai: "#6a4bd8",
    aiText: "#5236b8",
    human: "#0b7fab",
    humanText: "#07688c",
    violet: "#6a4bd8",
    orange: "#d9561f",
    pink: "#d9669f",
    blue: "#1f5fe0",
    success: "#1f8a4c",
    warning: "#a86400",
    error: "#c9382a",
  },
  sunset: {
    background: "#fff8f3",
    surface: "#fcefe6",
    elevated: "#ffffff",
    foreground: "#2a1a14",
    muted: "#7a6258",
    border: "#efd9cb",
    primary: "#d9480f",
    primaryText: "#b83a08",
    onPrimary: "#ffffff",
    ai: "#8a4fd8",
    aiText: "#6f35c0",
    human: "#b45309",
    humanText: "#92400e",
    violet: "#8a4fd8",
    orange: "#d9480f",
    pink: "#d6458a",
    blue: "#2f5fe0",
    success: "#1f8a4c",
    warning: "#a86400",
    error: "#c0302a",
  },
  luxe: {
    background: "#0a0908",
    surface: "#13110f",
    elevated: "#1d1a16",
    foreground: "#f5efe3",
    muted: "#a89f8d",
    border: "#38322a",
    primary: "#d4af6a",
    primaryText: "#e2c285",
    onPrimary: "#14100a",
    ai: "#b59cf0",
    aiText: "#cdbcff",
    human: "#e8c987",
    humanText: "#e8c987",
    violet: "#b59cf0",
    orange: "#e58a52",
    pink: "#e9a6c4",
    blue: "#7a9cf0",
    success: "#6fcf97",
    warning: "#e6b655",
    error: "#ee8e80",
  },
  contrast: {
    background: "#000000",
    surface: "#0a0a0a",
    elevated: "#141414",
    foreground: "#ffffff",
    muted: "#d0d0d0",
    border: "#8c8c8c",
    primary: "#ffe600",
    primaryText: "#ffe600",
    onPrimary: "#000000",
    ai: "#c9a8ff",
    aiText: "#dccaff",
    human: "#5ef0ff",
    humanText: "#5ef0ff",
    violet: "#c9a8ff",
    orange: "#ffa24d",
    pink: "#ff9ad0",
    blue: "#7cb0ff",
    success: "#4dff9a",
    warning: "#ffd24d",
    error: "#ff7a70",
  },
};

/** One small corner radius for the whole app. MUI multiplies it for sx values (borderRadius: 2 = 12px). */
export const RADIUS = 6;
export const FONT_SANS = '"Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
export const DRAWER_WIDTH = 264;
