"use client";

import { useEffect } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { EASE } from "./types";

export default function SuccessScreen({
  target = "/dashboard",
}: {
  target?: string;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();

  useEffect(() => {
    const t = setTimeout(() => router.push(target), 1600);
    return () => clearTimeout(t);
  }, [router, target]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="text-center"
    >
      <motion.svg
        width="64"
        height="64"
        viewBox="0 0 64 64"
        initial="hidden"
        animate="visible"
        className="mx-auto"
      >
        <motion.circle
          cx="32"
          cy="32"
          r="28"
          fill="none"
          stroke="#00e676"
          strokeWidth="2.5"
          variants={{
            hidden: { pathLength: 0, opacity: 0 },
            visible: {
              pathLength: 1,
              opacity: 1,
              transition: { duration: 0.5, ease: EASE },
            },
          }}
        />
        <motion.path
          d="M19 33 L28 42 L45 24"
          fill="none"
          stroke="#ffffff"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          variants={{
            hidden: { pathLength: 0 },
            visible: {
              pathLength: 1,
              transition: { duration: 0.35, delay: 0.4, ease: EASE },
            },
          }}
        />
      </motion.svg>

      <motion.h2
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="mt-5 font-display text-2xl text-white"
      >
        You&apos;re in.
      </motion.h2>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.75 }}
        className="mt-1.5 text-[13px] text-white/45"
      >
        Taking you to your dashboard…
      </motion.p>

      <motion.div
        className="mx-auto mt-6 h-0.5 w-32 overflow-hidden rounded-full bg-white/10"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.8 }}
      >
        <motion.div
          className="h-full bg-primary"
          initial={{ width: "0%" }}
          animate={{ width: "100%" }}
          transition={{ duration: reduce ? 0 : 1, delay: 0.85, ease: "linear" }}
        />
      </motion.div>
    </motion.div>
  );
}
