"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "@/lib/gsap";

export default function Preloader() {
  const [done, setDone] = useState(false);
  const [count, setCount] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDone(true);
      return;
    }

    const obj = { val: 0 };
    const tl = gsap.timeline({
      onComplete: () => setDone(true),
    });

    tl.to(obj, {
      val: 100,
      duration: 0.9,
      ease: "power2.out",
      onUpdate: () => setCount(Math.round(obj.val)),
    })
      .to(".preloader-strips > div", {
        yPercent: -100,
        stagger: 0.055,
        duration: 0.65,
        ease: "power4.inOut",
      })
      .to(
        rootRef.current,
        {
          opacity: 0,
          duration: 0.2,
          pointerEvents: "none",
        },
        "-=0.2"
      );

    return () => {
      tl.kill();
    };
  }, []);

  if (done) return null;

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-[#05070a]"
    >
      <div className="preloader-strips pointer-events-none absolute inset-0 grid grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-full w-full bg-[#0b0f14] border-r border-white/5" />
        ))}
      </div>

      <div className="relative z-10 flex flex-col items-center">
        <div className="relative mb-5 flex h-24 w-24 items-center justify-center">
          <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-[#0a8cff] border-r-[#0a8cff]/40" />
          <img
            src="/images/logo.jpg"
            alt="The Freak Gym"
            className="h-20 w-20 rounded-full object-cover ring-2 ring-[#0a8cff]/40"
          />
        </div>
        <span className="font-accent text-xs tracking-[0.35em] text-[#0a8cff] uppercase">
          JABALPUR · SADAR
        </span>
        <div className="mt-2 font-display text-6xl tracking-tight text-white md:text-8xl">
          THE <span className="text-[#0a8cff]">FREAK</span> GYM
        </div>
        <div className="mt-4 font-accent text-xl font-bold text-white/70 tabular-nums">
          {String(count).padStart(3, "0")}%
        </div>
      </div>
    </div>
  );
}
