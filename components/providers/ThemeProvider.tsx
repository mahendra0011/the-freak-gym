"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";

/**
 * Theme provider (class strategy) — replaces next-themes.
 *
 * Why not next-themes? It renders a blocking <script> from a client
 * component, which React 19 warns about ("Encountered a script tag while
 * rendering React component") and never executes on the client. Here the
 * pre-hydration init script lives in the root layout via
 * <Script strategy="beforeInteractive">, and this provider only mirrors
 * the persisted theme into React state via useSyncExternalStore — no
 * script tags are ever rendered by React on the client.
 *
 * Contract-compatible with the next-themes API surface this app uses:
 * `theme`, `resolvedTheme`, `setTheme`, `themes`. The localStorage key
 * stays "theme" so existing users keep their saved preference.
 */

export const THEME_STORAGE_KEY = "theme";
const THEME_CHANGE_EVENT = "freak-theme-change";

export const THEMES = [
  "light",
  "dark",
  "obsidian",
  "midnight",
  "emerald",
  "crimson",
  "sand",
] as const;

export type ThemeName = (typeof THEMES)[number] | "system";

const DEFAULT_THEME: ThemeName = "obsidian";

const ALL_THEME_CLASSES: readonly string[] = [...THEMES, "system"];

type ThemeContextValue = {
  theme: ThemeName | undefined;
  resolvedTheme: ThemeName | undefined;
  setTheme: (theme: ThemeName) => void;
  themes: readonly string[];
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isValidTheme(value: string | null): value is ThemeName {
  return (
    value !== null &&
    ((THEMES as readonly string[]).includes(value) || value === "system")
  );
}

function systemTheme(): ThemeName {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function readStoredTheme(): ThemeName {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isValidTheme(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function resolveTheme(theme: ThemeName): ThemeName {
  return theme === "system" ? systemTheme() : theme;
}

function applyThemeClass(theme: ThemeName) {
  const resolved = resolveTheme(theme);
  const root = document.documentElement;
  root.classList.remove(...ALL_THEME_CLASSES);
  root.classList.add(resolved);
  root.style.colorScheme =
    resolved === "light" || resolved === "sand" ? "light" : "dark";
}

/** Apply a theme with transitions temporarily disabled (no color fade). */
function applyThemeWithoutTransition(theme: ThemeName) {
  const style = document.createElement("style");
  style.appendChild(
    document.createTextNode(
      "*{-webkit-transition:none!important;transition:none!important}"
    )
  );
  document.head.appendChild(style);
  applyThemeClass(theme);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      style.remove();
    });
  });
}

function subscribeToTheme(onStoreChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY) onStoreChange();
  };
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  mq.addEventListener("change", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
    mq.removeEventListener("change", onStoreChange);
  };
}

function getThemeSnapshot(): ThemeName {
  return readStoredTheme();
}

function getServerThemeSnapshot(): ThemeName | undefined {
  return undefined;
}

function getResolvedSnapshot(): ThemeName {
  return resolveTheme(readStoredTheme());
}

function getServerResolvedSnapshot(): ThemeName | undefined {
  return undefined;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within <ThemeProvider>");
  }
  return ctx;
}

export default function ThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );
  const resolvedTheme = useSyncExternalStore(
    subscribeToTheme,
    getResolvedSnapshot,
    getServerResolvedSnapshot
  );

  const setTheme = useCallback((next: ThemeName) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // storage unavailable (private mode) — theme still applies this session
    }
    applyThemeWithoutTransition(next);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme, setTheme, themes: THEMES }),
    [theme, resolvedTheme, setTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
