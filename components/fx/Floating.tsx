"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { scrollState } from "@/lib/scrollState";

/**
 * Infinite, gentle levitation — used to keep hero portraits and
 * floating photos feeling alive without any scroll interaction.
 */
export default function Floating({
  children,
  className = "",
  y = 10,
  duration = 6,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  y?: number;
  duration?: number;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  const [scrolling, setScrolling] = useState(false);

  useEffect(() => {
    const unsubscribe = scrollState.subscribe(setScrolling);
    return () => {
      unsubscribe();
    };
  }, []);

  const animate = reduce || scrolling ? undefined : { y: [0, -y, 0] };

  return (
    <motion.div
      className={className}
      animate={animate}
      transition={{
        duration,
        delay,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    >
      {children}
    </motion.div>
  );
}
