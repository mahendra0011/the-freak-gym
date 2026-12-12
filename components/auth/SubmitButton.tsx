"use client";

import { useRef, type ReactNode } from "react";
import { motion, useMotionValue, useSpring } from "motion/react";
import { Loader2 } from "lucide-react";

export default function SubmitButton({
  children,
  loading,
}: {
  children: ReactNode;
  loading?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const x = useSpring(useMotionValue(0), { stiffness: 220, damping: 18 });
  const y = useSpring(useMotionValue(0), { stiffness: 220, damping: 18 });

  const move = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    x.set((e.clientX - (r.left + r.width / 2)) * 0.16);
    y.set((e.clientY - (r.top + r.height / 2)) * 0.28);
  };

  return (
    <motion.button
      ref={ref}
      type="submit"
      disabled={loading}
      style={{ x, y }}
      onMouseMove={move}
      onMouseLeave={() => {
        x.set(0);
        y.set(0);
      }}
      whileTap={{ scale: 0.975 }}
      className="group relative w-full overflow-hidden rounded-xl bg-[#0a8cff] py-4 font-display text-base tracking-[0.12em] text-[#031018] uppercase shadow-[0_10px_40px_-12px_rgba(10,140,255,.9)] transition-shadow duration-500 hover:shadow-[0_18px_60px_-12px_rgba(10,140,255,.95)] disabled:cursor-wait disabled:opacity-85"
    >
      <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,transparent_20%,rgba(255,255,255,.35)_45%,transparent_70%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      <span className="relative flex items-center justify-center gap-2">
        {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : children}
      </span>
    </motion.button>
  );
}
