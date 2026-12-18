"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { Palette } from "lucide-react";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

const THEMES = [
  { id: "obsidian", label: "Obsidian (Ultra Dark)", dot: "#0a8cff" },
  { id: "light", label: "Light", dot: "#2c64ef" },
  { id: "dark", label: "Dark", dot: "#4b7cf5" },
  { id: "midnight", label: "Midnight Indigo", dot: "#6366f1" },
  { id: "emerald", label: "Emerald Matrix", dot: "#10b981" },
  { id: "crimson", label: "Crimson Power", dot: "#f43f5e" },
  { id: "sand", label: "Warm Sand", dot: "#d97706" },
] as const;

export default function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const current = (mounted && theme) || "obsidian";
  const [customColor, setCustomColor] = useState("#0a8cff");
  const [hasCustom, setHasCustom] = useState(false);
  const [isCustomActive, setIsCustomActive] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("freak-custom-accent");
      const active = localStorage.getItem("freak-custom-theme-active") === "1";
      if (saved) {
        setCustomColor(saved);
        setHasCustom(true);
        if (active) {
          setIsCustomActive(true);
          document.documentElement.style.setProperty("--os-accent", saved);
          document.documentElement.style.setProperty("--os-accent-strong", saved);
          document.documentElement.style.setProperty("--primary", saved);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const deactivateCustomTheme = () => {
    setIsCustomActive(false);
    document.documentElement.style.removeProperty("--os-accent");
    document.documentElement.style.removeProperty("--os-accent-strong");
    document.documentElement.style.removeProperty("--primary");
    try {
      localStorage.setItem("freak-custom-theme-active", "0");
    } catch {
      // ignore
    }
  };

  const applyCustomColor = (hex: string) => {
    setCustomColor(hex);
    setHasCustom(true);
    setIsCustomActive(true);
    document.documentElement.style.setProperty("--os-accent", hex);
    document.documentElement.style.setProperty("--os-accent-strong", hex);
    document.documentElement.style.setProperty("--primary", hex);
    try {
      localStorage.setItem("freak-custom-accent", hex);
      localStorage.setItem("freak-custom-theme-active", "1");
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Switch theme"
        title="Switch theme (7 themes)"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "os-focus inline-flex h-8 w-8 items-center justify-center rounded-lg border border-os-line bg-os-raised/60 text-os-muted transition hover:text-os-text",
          className
        )}
      >
        <Palette className="h-4 w-4" />
      </button>

      {open && (
        <div
          className="absolute right-0 z-50 mt-2 w-52 rounded-xl border border-os-line bg-os-surface p-1.5 shadow-xl"
          onMouseLeave={() => setOpen(false)}
        >
          {THEMES.map((t) => {
            const active = !isCustomActive && current === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  deactivateCustomTheme();
                  setTheme(t.id);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition",
                  active
                    ? "bg-os-accent-soft text-os-text font-semibold"
                    : "text-os-secondary hover:bg-os-raised"
                )}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: t.dot }}
                />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
          {hasCustom && (
            <button
              type="button"
              onClick={() => {
                applyCustomColor(customColor);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition",
                isCustomActive
                  ? "bg-os-accent-soft text-os-text font-semibold"
                  : "text-os-secondary hover:bg-os-raised"
              )}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: customColor }}
              />
              <span className="truncate">Custom Theme</span>
            </button>
          )}
          <div className="mt-1.5 flex items-center justify-between border-t border-os-line px-2 pt-2">
            <span className="text-[11px] font-medium text-os-muted">Custom Color</span>
            <input
              type="color"
              value={customColor}
              onChange={(e) => applyCustomColor(e.target.value)}
              aria-label="Choose custom accent color"
              className="h-6 w-8 cursor-pointer rounded border border-os-line bg-transparent p-0"
            />
          </div>
        </div>
      )}
    </div>
  );
}
