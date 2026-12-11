import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { applyTheme, currentTheme } from "@/lib/theme";
import { schemeOf } from "@/theme/tokens";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const [light, setLight] = useState(false);
  useEffect(() => setLight(schemeOf(currentTheme()) === "light"), []);

  function toggle() {
    const next = !light;
    setLight(next);
    applyTheme(next ? "light" : "dark");
  }

  return (
    <button
      type="button"
      aria-label="Light theme"
      aria-pressed={light}
      onClick={toggle}
      className={cn(
        "grid size-9 place-items-center rounded-full border border-border text-foreground transition-colors duration-300 hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className,
      )}
    >
      {/* Icons follow the attribute, not state, so a saved light theme shows the right icon before hydration. */}
      <Sun aria-hidden className="size-4 light:hidden" />
      <Moon aria-hidden className="hidden size-4 light:block" />
    </button>
  );
}
