"use client";

import { useEffect } from "react";

/** Registers the member PWA service worker (production only). */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // SW registration is best-effort; app works without it.
    });
  }, []);
  return null;
}
