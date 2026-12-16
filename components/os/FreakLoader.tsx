"use client";

import { useEffect, useState } from "react";

export default function FreakLoader({ compact = false }: { compact?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [pct, setPct] = useState(12);

  useEffect(() => {
    // Only show the full-screen loader when navigation genuinely takes > 400ms
    const showTimer = setTimeout(() => setVisible(true), 400);
    const dur = 1800;
    let start: number | null = null;
    let rafId = 0;
    const ease = (t: number) =>
      t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    const frame = (ts: number) => {
      if (start === null) start = ts;
      const t = ((ts - start) % dur) / dur;
      setPct(Math.max(8, Math.round(ease(t) * 96)));
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
    return () => {
      clearTimeout(showTimer);
      cancelAnimationFrame(rafId);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`flex flex-col items-center justify-center ${
        compact ? "min-h-[55vh]" : "min-h-[72vh]"
      }`}
    >
      <div className="flex w-[min(82vw,280px)] flex-col items-center gap-6">
        <div className="relative h-32 w-32">
          <div
            className="absolute -inset-6 animate-pulse rounded-full"
            style={{
              background:
                "radial-gradient(circle, color-mix(in srgb, var(--os-accent, #0a8cff) 28%, transparent), transparent 68%)",
            }}
          />
          <div
            className="absolute -inset-3 animate-spin rounded-full opacity-45"
            style={{
              animationDuration: "2.4s",
              animationDirection: "reverse",
              background:
                "conic-gradient(from 180deg, transparent 0 70%, var(--os-accent-2, #7cc4ff) 100%)",
              WebkitMask:
                "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))",
              mask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))",
            }}
          />
          <div
            className="absolute -inset-1.5 animate-spin rounded-full"
            style={{
              animationDuration: "1.25s",
              background:
                "conic-gradient(from 0deg, transparent 0 55%, var(--os-accent, #0a8cff) 100%)",
              WebkitMask:
                "radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px))",
              mask: "radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px))",
            }}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo.jpg"
            alt="The Freak Gym"
            className="relative h-full w-full rounded-full object-cover ring-1 ring-white/10"
          />
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-os-inset">
          <div
            className="h-full rounded-full transition-[width] duration-75"
            style={{
              width: `${pct}%`,
              background:
                "linear-gradient(90deg, color-mix(in srgb, var(--os-accent, #0a8cff) 75%, #000), var(--os-accent, #0a8cff), var(--os-accent-2, #7cc4ff))",
              boxShadow: "0 0 10px var(--os-accent, #0a8cff)",
            }}
          />
        </div>

        <div className="-mt-3 flex w-full items-center justify-between text-[11px] font-bold tracking-[0.16em]">
          <span className="text-os-accent-2 uppercase">
            Bigger · Better · Stronger
          </span>
          <span className="text-os-text tabular-nums">{pct}%</span>
        </div>
      </div>
    </div>
  );
}
