"use client";

import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap } from "@/lib/gsap";
import { scrollState } from "@/lib/scrollState";

/**
 * Ambient, infinitely drifting LED-style glow.
 * Purely decorative — always pointer-events-none and hidden for
 * users who prefer reduced motion.
 */
export default function AuroraField({
  className = "",
  intensity = 1,
}: {
  className?: string;
  intensity?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const tweenRefs = useRef<ReturnType<typeof gsap.to>[]>([]);

  // Pause/resume the decorative GSAP tweens while scrolling so the main
  // thread stays free for Lenis + ScrollTrigger.
  useEffect(() => {
    const unsubscribe = scrollState.subscribe((scrolling) => {
      tweenRefs.current.forEach((t) => (scrolling ? t.pause() : t.play()));
    });
    return () => {
      unsubscribe();
    };
  }, []);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const orbs = gsap.utils.toArray<HTMLElement>(".aurora-orb", ref.current);
      tweenRefs.current = [];
      orbs.forEach((orb, i) => {
        gsap.set(orb, { xPercent: -50, yPercent: -50 });
        const t = gsap.to(orb, {
          x: gsap.utils.random(-110, 110),
          y: gsap.utils.random(-80, 80),
          scale: gsap.utils.random(0.85, 1.3),
          duration: gsap.utils.random(9, 16),
          delay: i * 0.5,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
        tweenRefs.current.push(t);
      });

      const sheen = ref.current?.querySelector<HTMLElement>(".aurora-sheen");
      if (sheen) {
        const t = gsap.to(sheen, {
          rotate: 360,
          duration: 46,
          repeat: -1,
          ease: "none",
        });
        tweenRefs.current.push(t);
      }
    },
    { scope: ref }
  );

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden ${className}`}
    >
      <div
        className="aurora-orb absolute h-[42vmax] w-[42vmax] rounded-full blur-[90px]"
        style={{
          left: "18%",
          top: "12%",
          opacity: 0.5 * intensity,
          background:
            "radial-gradient(circle, rgba(37,99,235,0.55), rgba(37,99,235,0) 68%)",
        }}
      />
      <div
        className="aurora-orb absolute h-[34vmax] w-[34vmax] rounded-full blur-[80px]"
        style={{
          left: "78%",
          top: "64%",
          opacity: 0.38 * intensity,
          background:
            "radial-gradient(circle, rgba(56,189,248,0.5), rgba(56,189,248,0) 68%)",
        }}
      />
      <div
        className="aurora-orb absolute h-[26vmax] w-[26vmax] rounded-full blur-[70px]"
        style={{
          left: "52%",
          top: "88%",
          opacity: 0.26 * intensity,
          background:
            "radial-gradient(circle, rgba(129,140,248,0.55), rgba(129,140,248,0) 70%)",
        }}
      />

      {/* slow-rotating conic sheen for a live LED feel */}
      <div className="aurora-sheen absolute top-1/2 left-1/2 h-[70vmax] w-[70vmax] -translate-x-1/2 -translate-y-1/2 opacity-[0.07] [background:conic-gradient(from_0deg,transparent_0deg,rgba(59,130,246,0.9)_70deg,transparent_150deg,transparent_360deg)]" />
    </div>
  );
}
