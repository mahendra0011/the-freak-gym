"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

const ORDER = ["light", "dark", "system"] as const;
type Mode = (typeof ORDER)[number];

const META: Record<Mode, { icon: typeof Sun; label: string }> = {
  light: { icon: Sun, label: "Light" },
  dark: { icon: Moon, label: "Dark" },
  system: { icon: Monitor, label: "System" },
};

/** Cycles Light → Dark → System. Renders a stable placeholder until mounted. */
export default function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  // Hydration-safe "mounted" flag without setState-in-effect.
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const current = (mounted && (theme as Mode)) || "dark";
  const { icon: Icon, label } = META[current] ?? META.dark;

  return (
    <button
      type="button"
      aria-label={`Theme: ${label}. Click to change.`}
      title={`Theme · ${label}`}
      onClick={() => {
        const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
        setTheme(next);
      }}
      className={cn(
        "os-focus inline-flex h-8 w-8 items-center justify-center rounded-lg border border-os-line bg-os-raised/60 text-os-muted transition hover:text-os-text",
        className
      )}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}
