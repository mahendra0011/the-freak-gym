"use client";

import { useRef } from "react";
import { motion, useInView } from "motion/react";

interface TileRevealProps {
  children: React.ReactNode;
  rows?: number;
  cols?: number;
  className?: string;
}

export default function TileReveal({
  children,
  rows = 3,
  cols = 4,
  className = "",
}: TileRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const total = rows * cols;

  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`}>
      {children}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 grid"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: total }).map((_, i) => {
          const r = Math.floor(i / cols);
          const c = i % cols;
          const delay = (r + c) * 0.055;
          return (
            <motion.div
              key={i}
              initial={{ scaleY: 1 }}
              animate={inView ? { scaleY: 0 } : { scaleY: 1 }}
              transition={{
                duration: 0.45,
                delay,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ transformOrigin: "top" }}
              className="bg-background"
            />
          );
        })}
      </div>
    </div>
  );
}
