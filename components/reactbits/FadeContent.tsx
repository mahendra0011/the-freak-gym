"use client";

import { useRef } from "react";
import { motion, useInView } from "motion/react";

interface FadeContentProps {
  children: React.ReactNode;
  blur?: boolean;
  duration?: number;
  delay?: number;
  y?: number;
  className?: string;
}

export default function FadeContent({
  children,
  blur = true,
  duration = 0.65,
  delay = 0,
  y = 18,
  className = "",
}: FadeContentProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });

  return (
    <motion.div
      ref={ref}
      initial={{
        opacity: 0,
        y,
        filter: blur ? "blur(6px)" : "blur(0px)",
      }}
      animate={
        inView
          ? { opacity: 1, y: 0, filter: "blur(0px)" }
          : { opacity: 0, y, filter: blur ? "blur(6px)" : "blur(0px)" }
      }
      transition={{
        duration,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
