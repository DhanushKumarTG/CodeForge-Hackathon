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
import { THEME_KEY } from "@/lib/theme";
import { createAppTheme } from "./theme";
import type { Mode } from "./tokens";

interface ColorMode {
  mode: Mode;
  toggle: () => void;
}
const Ctx = createContext<ColorMode>({ mode: "dark", toggle: () => {} });
export const useColorMode = () => useContext(Ctx);

const readMode = (): Mode =>
  document.documentElement.dataset["theme"] === "light" ? "light" : "dark";

/**
 * Applies the one central MUI theme. The mode follows the same data-theme attribute the landing
 * page toggle writes, so both areas always agree.
 */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>("dark");

  useEffect(() => {
    setMode(readMode());
    const observer = new MutationObserver(() => setMode(readMode()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  const toggle = useCallback(() => {
    const next: Mode = readMode() === "light" ? "dark" : "light";
    if (next === "light") document.documentElement.dataset["theme"] = "light";
    else delete document.documentElement.dataset["theme"];
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      /* private mode: the choice just will not persist */
    }
  }, []);

  const theme = useMemo(() => createAppTheme(mode), [mode]);
  const value = useMemo(() => ({ mode, toggle }), [mode, toggle]);

  return (
    <Ctx.Provider value={value}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </Ctx.Provider>
  );
}
