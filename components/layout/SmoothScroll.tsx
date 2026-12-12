"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { scrollState } from "@/lib/scrollState";

declare global {
  interface Window {
    __lenis?: Lenis;
  }
}

export default function SmoothScroll({
  children,
}: {
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const lenis = new Lenis({
      // lerp = buttery inertia (lower = smoother / longer glide).
      // 0.06 bahut floaty/heavy lagta hai mobile par; 0.09 balanced smooth hai.
      lerp: 0.09,
      smoothWheel: true,
      wheelMultiplier: 0.85,
      touchMultiplier: 1.0,
      syncTouch: true, // touch se direct follow hota hai, "hand" nahi lagta
      overscroll: false,
      autoRaf: false,
      anchors: false,
    });

    // Keep GSAP ScrollTrigger perfectly in sync with Lenis.
    // Also tell decorative FX to pause while scrolling so the main thread
    // stays free for the scroll itself.
    let scrollEndTimer: ReturnType<typeof setTimeout> | undefined;
    let wasScrolling = false;
    lenis.on("scroll", () => {
      ScrollTrigger.update();
      if (!wasScrolling) {
        wasScrolling = true;
        scrollState.isScrolling = true;
      }
      clearTimeout(scrollEndTimer);
      scrollEndTimer = setTimeout(() => {
        wasScrolling = false;
        scrollState.isScrolling = false;
      }, 150);
    });
    window.__lenis = lenis;

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Smooth-scroll in-page #anchor links via Lenis
    const onAnchorClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest("a[href^='#']");
      if (!target) return;
      const href = target.getAttribute("href");
      if (!href || href === "#") return;
      const el = document.querySelector(href);
      if (!el) return;
      e.preventDefault();
      lenis.scrollTo(el as HTMLElement, {
        offset: -72,
        duration: 1.35,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // easeOutExpo
      });
    };

    document.addEventListener("click", onAnchorClick);

    // Re-measure ScrollTrigger after layout shifts (images, tabs, fonts)
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => ScrollTrigger.refresh(), 150);
    };

    window.addEventListener("load", refresh);
    const resizeObserver = new ResizeObserver(refresh);
    resizeObserver.observe(document.body);

    ScrollTrigger.refresh();

    return () => {
      document.removeEventListener("click", onAnchorClick);
      window.removeEventListener("load", refresh);
      resizeObserver.disconnect();
      clearTimeout(refreshTimer);
      gsap.ticker.remove(tick);
      lenis.destroy();
      delete window.__lenis;
    };
  }, []);

  return <>{children}</>;
}
