"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { scrollState } from "@/lib/scrollState";

/**
 * Continuous "sonar" rings behind a card or image.
 * Pure decoration, respects prefers-reduced-motion and pauses while scrolling.
 */
export default function PulseHalo({
  className = "",
}: {
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [scrolling, setScrolling] = useState(false);

  useEffect(() => {
    const unsubscribe = scrollState.subscribe(setScrolling);
    return () => {
      unsubscribe();
    };
  }, []);

  if (reduce) return null;

  const animate = scrolling
    ? undefined
    : { scale: [0.9, 1.14], opacity: [0.45, 0] };

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${className}`}
    >
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="absolute inset-0 rounded-[inherit] border border-primary/30"
          initial={{ scale: 0.9, opacity: 0 }}
          animate={animate}
          transition={{
            duration: 4.5,
            delay: i * 1.5,
            repeat: Infinity,
            ease: "easeOut",
          }}
        />
      ))}
    </div>
  );
}
