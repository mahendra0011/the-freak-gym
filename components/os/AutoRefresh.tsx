"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Keeps server-rendered dashboards fresh without a websocket.
 *
 * Refreshes the current route on an interval, when the tab becomes visible
 * again, and on window focus. Ticks are skipped while the user is typing in a
 * form field, while a dialog is open, or on screens with a time-sensitive
 * token (gate scanner / member QR) so live data never interrupts input.
 */
const SKIP_PREFIXES = ["/owner/attendance/gate", "/member/qr", "/member/scan", "/auth"];

export default function AutoRefresh({
  intervalMs = 120000,
}: {
  intervalMs?: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const lastRefresh = useRef(Date.now());

  useEffect(() => {
    if (SKIP_PREFIXES.some((p) => pathname.startsWith(p))) return;

    let cancelled = false;

    const refresh = () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible") return;
      const el = document.activeElement;
      if (
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement ||
        el?.getAttribute("role") === "dialog" ||
        document.querySelector('[role="dialog"][data-state="open"]')
      ) {
        return;
      }
      lastRefresh.current = Date.now();
      router.refresh();
    };

    const timer = window.setInterval(refresh, intervalMs);

    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRefresh.current > 30000) {
        refresh();
      }
    };
    const onFocus = () => {
      if (Date.now() - lastRefresh.current > 30000) refresh();
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [intervalMs, pathname, router]);

  return null;
}
