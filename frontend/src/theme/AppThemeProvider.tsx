import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ThemeProvider } from "@mui/material/styles";
import { applyTheme, currentTheme } from "@/lib/theme";
import { createAppTheme } from "./theme";
import { DEFAULT_THEME, schemeOf, type Mode, type ThemeId } from "./tokens";

interface ColorMode {
  /** Which theme is showing. */
  theme: ThemeId;
  /** Light or dark, whatever the theme: use this for icons and shadows. */
  mode: Mode;
  setTheme: (id: ThemeId) => void;
  /** Quick switch between the plain light and dark themes. */
  toggle: () => void;
}
const Ctx = createContext<ColorMode>({
  theme: DEFAULT_THEME,
  mode: "dark",
  setTheme: () => {},
  toggle: () => {},
});
export const useColorMode = () => useContext(Ctx);

/**
 * Applies the one central MUI theme. The theme follows the data-theme attribute that the landing
 * page and the saved-theme script also use, so every part of the app always agrees.
 */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(DEFAULT_THEME);

  useEffect(() => {
    setThemeState(currentTheme());
    const observer = new MutationObserver(() => setThemeState(currentTheme()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  const setTheme = useCallback((id: ThemeId) => applyTheme(id), []);
  const toggle = useCallback(
    () => applyTheme(schemeOf(currentTheme()) === "light" ? "dark" : "light"),
    [],
  );

  const muiTheme = useMemo(() => createAppTheme(theme), [theme]);
  const value = useMemo(
    () => ({ theme, mode: schemeOf(theme), setTheme, toggle }),
    [theme, setTheme, toggle],
  );

  return (
    <Ctx.Provider value={value}>
      <ThemeProvider theme={muiTheme}>{children}</ThemeProvider>
    </Ctx.Provider>
  );
}
