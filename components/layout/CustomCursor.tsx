"use client";

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";

export default function CustomCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    const qxDot = gsap.quickTo(dot, "x", { duration: 0.08, ease: "power3.out" });
    const qyDot = gsap.quickTo(dot, "y", { duration: 0.08, ease: "power3.out" });
    const qxRing = gsap.quickTo(ring, "x", { duration: 0.28, ease: "power3.out" });
    const qyRing = gsap.quickTo(ring, "y", { duration: 0.28, ease: "power3.out" });

    const onMove = (e: MouseEvent) => {
      dot.style.opacity = "1";
      ring.style.opacity = "1";
      qxDot(e.clientX);
      qyDot(e.clientY);
      qxRing(e.clientX);
      qyRing(e.clientY);
    };

    const onOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("a, button, [data-cursor='hover']")) {
        gsap.to(ring, { scale: 2.1, borderColor: "#0a8cff", duration: 0.25 });
      } else {
        gsap.to(ring, { scale: 1, borderColor: "rgba(255,255,255,0.45)", duration: 0.25 });
      }
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseover", onOver);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseover", onOver);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[95] hidden lg:block">
      <div
        ref={dotRef}
        className="fixed top-0 left-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#0a8cff] opacity-0"
      />
      <div
        ref={ringRef}
        className="fixed top-0 left-0 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/45 opacity-0 mix-blend-difference"
      />
    </div>
  );
}
