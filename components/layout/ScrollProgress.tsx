"use client";

import { motion, useScroll, useSpring } from "motion/react";

export default function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 26,
    mass: 0.3,
  });

  return (
    <div className="pointer-events-none fixed top-0 right-0 left-0 z-[80] h-[3px]">
      <motion.div
        style={{ scaleX }}
        className="relative h-full origin-left bg-gradient-to-r from-primary via-blue-400 to-cyan-300 motion-reduce:bg-primary"
      >
        <span className="absolute top-1/2 right-0 h-[7px] w-[7px] -translate-y-1/2 translate-x-1/2 rounded-full bg-cyan-200 shadow-[0_0_14px_4px_rgba(59,130,246,0.75)]" />
      </motion.div>
    </div>
  );
}
