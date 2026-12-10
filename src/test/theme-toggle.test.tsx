import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ThemeToggle } from "@/components/layout/ThemeToggle";

describe("ThemeToggle", () => {
  afterEach(() => {
    cleanup();
    delete document.documentElement.dataset["theme"];
    window.localStorage.clear();
  });

  it("switches to light, saves it, and back to dark", () => {
    render(<ThemeToggle />);
    const button = screen.getByRole("button", { name: "Light theme" });
    expect(button).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(button);
    expect(document.documentElement.dataset["theme"]).toBe("light");
    expect(window.localStorage.getItem("theme")).toBe("light");
    expect(button).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(button);
    expect(document.documentElement.dataset["theme"]).toBeUndefined();
    expect(window.localStorage.getItem("theme")).toBe("dark");
  });

  it("starts pressed when the page already has the light theme", () => {
    document.documentElement.dataset["theme"] = "light";
    render(<ThemeToggle />);
    expect(screen.getByRole("button", { name: "Light theme" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
