"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

const ALL_THEME_CLASSES = [
  "light",
  "dark",
  "obsidian",
  "midnight",
  "emerald",
  "crimson",
  "sand",
  "system",
] as const;

export default function ThemeToggle({ className = "" }: { className?: string }) {
  // Deterministic default so the server and first client render match exactly
  // (no hydration mismatch). Synced from the <html> class after mount.
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const cl = document.documentElement.classList;
    setIsDark(!(cl.contains("light") || cl.contains("sand")));
  }, []);

  const toggle = () => {
    const nextDark = !isDark;
    const next = nextDark ? "dark" : "light";
    const root = document.documentElement;
    // Replace any named theme class so light/dark actually takes effect
    // (the server may have rendered "obsidian", not "dark").
    root.classList.remove(...ALL_THEME_CLASSES);
    root.classList.add(next);
    root.style.colorScheme = next;
    setIsDark(nextDark);
    try {
      localStorage.setItem("theme", next);
      document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      // ignore storage errors
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={className}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-amber-400" />
      ) : (
        <Moon className="h-4 w-4 text-foreground" />
      )}
    </Button>
  );
}
