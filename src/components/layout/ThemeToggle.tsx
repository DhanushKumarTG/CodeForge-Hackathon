import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { THEME_KEY } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const [light, setLight] = useState(false);
  useEffect(() => setLight(document.documentElement.dataset["theme"] === "light"), []);

  function toggle() {
    const next = !light;
    setLight(next);
    if (next) document.documentElement.dataset["theme"] = "light";
    else delete document.documentElement.dataset["theme"];
    try {
      window.localStorage.setItem(THEME_KEY, next ? "light" : "dark");
    } catch {
      // Storage blocked (private mode): the choice lasts for this visit only.
    }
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
