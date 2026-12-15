"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Live member QR helpers:
 * - QrWindowRefresh: silently router.refresh()es the server-rendered QR
 *   page the moment the token window rolls over, so the displayed code is
 *   always the current valid token (no manual Refresh taps).
 * - QrCountdown: ticking seconds-left badge synced to the window boundary.
 */
export function QrWindowRefresh({ expirySeconds }: { expirySeconds: number }) {
  const router = useRouter();

  useEffect(() => {
    const windowOf = (t: number) => Math.floor(t / 1000 / expirySeconds);
    let last = windowOf(Date.now());
    const timer = window.setInterval(() => {
      const now = windowOf(Date.now());
      if (now !== last) {
        last = now;
        router.refresh();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [expirySeconds, router]);

  return null;
}

export function QrCountdown({ expirySeconds }: { expirySeconds: number }) {
  const [left, setLeft] = useState(() => expirySeconds - (Math.floor(Date.now() / 1000) % expirySeconds));

  useEffect(() => {
    const tick = () =>
      setLeft(expirySeconds - (Math.floor(Date.now() / 1000) % expirySeconds));
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [expirySeconds]);

  return (
    <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#05070a] px-2 text-[10px] font-bold text-white/40 tabular-nums">
      {left}s
    </span>
  );
}
