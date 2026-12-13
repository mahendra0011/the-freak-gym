"use client";

import { motion, useReducedMotion } from "motion/react";
import { pageTransition } from "@/lib/motion";

/** Route transition wrapper for the whole app shell (file 20). */
export default function OsTemplate({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();

  if (reduce) return <>{children}</>;

  return (
    <motion.div
      initial={pageTransition.initial}
      animate={pageTransition.animate}
      transition={pageTransition.transition}
    >
      {children}
    </motion.div>
  );
}
