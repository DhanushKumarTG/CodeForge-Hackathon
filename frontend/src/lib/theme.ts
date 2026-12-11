import { DEFAULT_THEME, THEMES, TOKENS, isThemeId, schemeOf, type ThemeId } from "../theme/tokens";

export const THEME_KEY = "theme";

/**
 * Switches the whole app to a theme and remembers it. The default (dark) needs no attribute, so the
 * page stays as it was before themes existed. `data-scheme` lets CSS and Tailwind ask "is this a light
 * theme?" without listing every light theme by name.
 */
export function applyTheme(id: ThemeId): void {
  const root = document.documentElement;
  if (id === DEFAULT_THEME) delete root.dataset["theme"];
  else root.dataset["theme"] = id;
  root.dataset["scheme"] = schemeOf(id);
  try {
    window.localStorage.setItem(THEME_KEY, id);
  } catch {
    // Storage blocked (private mode): the choice lasts for this visit only.
  }
}

/** The theme the page currently shows, read from the attribute so it is right before hydration. */
export function currentTheme(): ThemeId {
  const v = document.documentElement.dataset["theme"];
  return isThemeId(v) ? v : DEFAULT_THEME;
}

const schemes = JSON.stringify(Object.fromEntries(THEMES.map((t) => [t.id, t.scheme])));

/** Runs in <head> before paint: applies the saved theme (only ids we know, so a stale value is ignored). */
export const THEME_SCRIPT = `try{var s=${schemes},t=window.localStorage.getItem("${THEME_KEY}");if(t&&t!=="${DEFAULT_THEME}"&&s[t]){document.documentElement.dataset.theme=t;document.documentElement.dataset.scheme=s[t]}}catch(e){}`;

/**
 * CSS variables for the landing page, generated from the same tokens as the MUI theme so the two can
 * never drift. Dark and light keep their hand-tuned blocks in styles.css; every other theme is built here.
 */
export const THEME_CSS = THEMES.filter((t) => t.id !== "dark" && t.id !== "light")
  .map((t) => {
    const k = TOKENS[t.id];
    const v: Record<string, string> = {
      background: k.background,
      surface: k.surface,
      elevated: k.elevated,
      foreground: k.foreground,
      card: k.surface,
      "card-foreground": k.foreground,
      popover: k.elevated,
      "popover-foreground": k.foreground,
      primary: k.primary,
      "primary-foreground": k.onPrimary,
      secondary: k.elevated,
      "secondary-foreground": k.foreground,
      muted: k.elevated,
      "muted-foreground": k.muted,
      accent: k.violet,
      "accent-foreground": k.background,
      violet: k.violet,
      orange: k.orange,
      pink: k.pink,
      blue: k.blue,
      destructive: k.error,
      "destructive-foreground": k.background,
      border: k.border,
      input: k.border,
      ring: k.primary,
    };
    const body = Object.entries(v)
      .map(([n, c]) => `--${n}:${c}`)
      .join(";");
    return `:root[data-theme="${t.id}"]{color-scheme:${t.scheme};${body}}`;
  })
  .join("\n");
