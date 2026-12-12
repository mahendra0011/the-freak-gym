/**
 * Shared, lightweight "is the page currently being scrolled?" flag.
 * SmoothScroll sets it once at scroll start and again ~150ms after scroll
 * stops — so decorative FX (canvas/GSAP/Framer Motion) can pause while the
 * user scrolls and resume when it settles. Notifications are only fired on
 * start/end (not every Lenis frame), so this stays cheap.
 */
let isScrolling = false;
const listeners = new Set<(v: boolean) => void>();

export const scrollState = {
  get isScrolling() {
    return isScrolling;
  },
  set isScrolling(value: boolean) {
    if (value === isScrolling) return;
    isScrolling = value;
    listeners.forEach((fn) => fn(value));
  },
  subscribe(listener: (v: boolean) => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
