"use client";

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";

/**
 * Blue panel sweep played whenever an in-page anchor (#section) is used.
 * It listens to hashchange so native / Lenis scrolling is untouched.
 */
export default function SectionWipe() {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    gsap.set(panel, { scaleY: 0, transformOrigin: "top" });

    const onHash = () => {
      gsap
        .timeline()
        .to(panel, { scaleY: 1, duration: 0.35, ease: "power3.inOut" })
        .to(panel, {
          scaleY: 0,
          duration: 0.4,
          ease: "power3.inOut",
          transformOrigin: "bottom",
          delay: 0.05,
          onComplete: () => gsap.set(panel, { transformOrigin: "top" }),
        });
    };

    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[115]">
      <div
        ref={panelRef}
        style={{ transform: "scaleY(0)", transformOrigin: "top" }}
        className="h-full w-full bg-[#0a8cff]"
      />
    </div>
  );
}
