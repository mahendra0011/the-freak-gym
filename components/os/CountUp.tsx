"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { duration } from "@/lib/motion";

/**
 * Animated KPI number. Formats with the Indian grouping by default and always
 * renders tabular numerals so widths never jump.
 */
export default function CountUp({
  value,
  duration: dur = duration.count,
  format = "number",
  prefix = "",
  suffix = "",
  className,
}: {
  value: number;
  duration?: number;
  /** Serializable format key — functions can't cross the server→client boundary. */
  format?: "number" | "inr";
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);

  useEffect(() => {
    if (reduce) return;
    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / (dur * 1000));
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (value - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, dur, reduce]);

  const shown = reduce ? value : display;

  const text =
    format === "inr"
      ? new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0,
        }).format(Math.round(shown))
      : new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(
          Math.round(shown)
        );

  return (
    <span className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {prefix}
      {text}
      {suffix}
    </span>
  );
}
