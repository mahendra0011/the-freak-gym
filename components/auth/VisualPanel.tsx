"use client";

import Image from "next/image";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
} from "motion/react";
import { Star } from "lucide-react";
import type { Mode } from "./types";
import { EASE } from "./types";

export default function VisualPanel({ mode }: { mode: Mode }) {
  const reduce = useReducedMotion();
  const mx = useSpring(useMotionValue(0), { stiffness: 70, damping: 20 });
  const my = useSpring(useMotionValue(0), { stiffness: 70, damping: 20 });

  const bgX = useTransform(mx, (v) => v * 12);
  const bgY = useTransform(my, (v) => v * 12);
  const txtX = useTransform(mx, (v) => v * -22);
  const txtY = useTransform(my, (v) => v * -10);
  const atX = useTransform(mx, (v) => v * 26);
  const atY = useTransform(my, (v) => v * 16);

  return (
    <motion.aside
      aria-hidden="true"
      initial={reduce ? false : { clipPath: "inset(0 100% 0 0)" }}
      animate={{ clipPath: "inset(0 0% 0 0)" }}
      transition={{ duration: 1.1, ease: EASE }}
      onMouseMove={(e) => {
        if (reduce) return;
        mx.set(e.clientX / window.innerWidth - 0.5);
        my.set(e.clientY / window.innerHeight - 0.5);
      }}
      className="relative hidden overflow-hidden border-r border-white/5 lg:block"
    >
      {/* background gym floor */}
      <motion.div style={{ x: bgX, y: bgY }} className="absolute -inset-8">
        <Image
          src="/images/gym-wide-floor.webp"
          alt=""
          fill
          priority
          sizes="60vw"
          className="object-cover brightness-[.42] saturate-[1.15]"
        />
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_20%_20%,transparent_10%,#05070a_75%)]" />
      </motion.div>

      {/* slat-panel texture */}
      <div className="slats absolute inset-y-0 left-0 w-1/3 opacity-25 mix-blend-overlay" />

      {/* outlined mode text behind athlete */}
      <motion.div
        style={{ x: txtX, y: txtY }}
        className="absolute top-[16%] left-7 z-10 max-w-[70%]"
      >
        <AnimatePresence mode="wait">
          <motion.h2
            key={mode}
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 0.9, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            transition={{ duration: 0.6, ease: EASE }}
            className="font-display text-[8.5vw] leading-[0.84] tracking-tight text-white uppercase"
          >
            {mode === "login" ? "BEAST" : "DAY"}
            <br />
            <span className="text-transparent [-webkit-text-stroke:2px_#ffffff]">
              {mode === "login" ? "MODE" : "ONE"}
            </span>
          </motion.h2>
        </AnimatePresence>
      </motion.div>

      {/* athlete frame */}
      <motion.div
        style={{ x: atX, y: atY }}
        className="absolute right-0 bottom-0 z-20 h-[78%] w-[58%]"
      >
        <div className="relative h-full w-full overflow-hidden rounded-tl-[2.5rem] border-t border-l border-white/10 shadow-[0_0_120px_rgba(10,140,255,.35)]">
          <Image
            src="/images/founder-portrait.webp"
            alt="Anshul Prajapati training at The Freak Gym, Jabalpur"
            fill
            priority
            sizes="40vw"
            className="object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#05070a] via-[#05070a]/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#05070a] to-transparent" />
        </div>
      </motion.div>

      {/* LED line */}
      <span className="led-line absolute inset-x-0 top-[64%] z-30 opacity-80" />

      {/* bottom content */}
      <div className="absolute inset-x-0 bottom-0 z-40 flex items-end justify-between gap-6 p-8">
        <div className="max-w-[62%]">
          <p className="font-display text-3xl leading-none uppercase text-white">
            THE <span className="text-[#0a8cff]">FREAK</span> GYM
          </p>
          <p className="mt-2 text-sm leading-relaxed text-white/70">
            Jabalpur ka sabse bada FREAK. Login karo aur apna plan, progress aur
            schedule ek jagah dekho.
          </p>
        </div>

        <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md">
          <Star className="h-3.5 w-3.5 fill-[#00e676] text-[#00e676]" />
          4.8★ Google
        </span>
      </div>

      {/* vertical label */}
      <span className="absolute top-1/2 right-4 z-40 -translate-y-1/2 rotate-90 font-accent text-[10px] tracking-[0.4em] text-white/45 uppercase">
        3rd floor · Sadar Main Rd
      </span>
    </motion.aside>
  );
}
