"use client";

import { useEffect, useRef } from "react";
import { useInView, useMotionValue, useSpring } from "motion/react";

interface CountUpProps {
  to: number;
  from?: number;
  decimals?: number;
  suffix?: string;
  duration?: number;
  className?: string;
}

export default function CountUp({
  to,
  from = 0,
  decimals = 0,
  suffix = "",
  duration = 1.4,
  className = "",
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const motionValue = useMotionValue(from);
  const springValue = useSpring(motionValue, {
    damping: 20 + 40 * (1 / duration),
    stiffness: 100 * (1 / duration),
  });
  const isInView = useInView(ref, { once: true, margin: "0px" });

  useEffect(() => {
    if (!ref.current) return;
    ref.current.textContent = `${from.toFixed(decimals)}${suffix}`;
  }, [from, decimals, suffix]);

  useEffect(() => {
    if (isInView) {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        if (ref.current) ref.current.textContent = `${to.toFixed(decimals)}${suffix}`;
        return;
      }
      motionValue.set(to);
    }
  }, [isInView, motionValue, to, decimals, suffix]);

  useEffect(() => {
    const unsubscribe = springValue.on("change", (latest) => {
      if (ref.current) {
        ref.current.textContent = `${latest.toFixed(decimals)}${suffix}`;
      }
    });
    return () => unsubscribe();
  }, [springValue, decimals, suffix]);

  return (
    <span ref={ref} className={className}>
      {from.toFixed(decimals)}
      {suffix}
    </span>
  );
}
