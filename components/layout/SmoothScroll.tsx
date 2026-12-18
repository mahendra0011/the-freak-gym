"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { scrollState } from "@/lib/scrollState";

declare global {
  interface Window {
    __lenis?: Lenis;
  }
}

/**
 * Marketing-site only. The owner OS and member app are dense, scrollable
 * workspaces (tables, forms, sidebars) — hijacking their wheel with Lenis
 * and running a permanent GSAP ticker + ScrollTrigger measurement loop made
 * them feel laggy/hung. They use native scrolling instead.
 */
const APP_PREFIXES = ["/owner", "/member", "/auth", "/join"];

export default function SmoothScroll({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isApp = APP_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  useEffect(() => {
    if (isApp) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    // Touch devices: native momentum scrolling is smoother than syncTouch.
    if (window.matchMedia("(pointer: coarse)").matches) {
      return;
    }

    const lenis = new Lenis({
      lerp: 0.075,
      smoothWheel: true,
      wheelMultiplier: 0.9,
      touchMultiplier: 1.0,
      syncTouch: true,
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
      refreshTimer = setTimeout(() => ScrollTrigger.refresh(), 200);
    };

    // Only refresh on real viewport resizes — observing <body> fired refresh
    // on every height change caused by tabs, menus, or streamed content.
    let lastWidth = window.innerWidth;
    const onResize = () => {
      if (Math.abs(window.innerWidth - lastWidth) < 2) return;
      lastWidth = window.innerWidth;
      refresh();
    };

    window.addEventListener("load", refresh);
    window.addEventListener("resize", onResize);

    ScrollTrigger.refresh();

    return () => {
      document.removeEventListener("click", onAnchorClick);
      window.removeEventListener("load", refresh);
      window.removeEventListener("resize", onResize);
      clearTimeout(refreshTimer);
      clearTimeout(scrollEndTimer);
      scrollState.isScrolling = false;
      gsap.ticker.remove(tick);
      lenis.destroy();
      delete window.__lenis;
    };
  }, [isApp]);

  return <>{children}</>;
}
