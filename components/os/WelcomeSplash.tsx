"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";

const SEEN_KEY = "freak:welcome_shown";
/** Hard cap so a stalled/blocked video can never leave a black screen up. */
const MAX_VISIBLE_MS = 12000;

/**
 * Intro video overlay. Shown once per login session (sessionStorage) with a
 * genuine buffering spinner while the video loads/buffers.
 */
export default function WelcomeSplash() {
  const [show, setShow] = useState(false);
  const [buffering, setBuffering] = useState(true);

  useEffect(() => {
    try {
      if (!sessionStorage.getItem(SEEN_KEY)) {
        sessionStorage.setItem(SEEN_KEY, "1");
        setShow(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!show) return;
    const timer = window.setTimeout(() => setShow(false), MAX_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [show]);

  if (!show || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black">
      <video
        src="/videos/welcome-intro.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onEnded={() => setShow(false)}
        onError={() => setShow(false)}
        className="h-full w-full object-contain"
      />
      {buffering && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 text-white">
          <Loader2 className="h-8 w-8 animate-spin text-[#0a8cff]" />
          <span className="text-xs font-medium tracking-wide text-white/80">Loading...</span>
        </div>
      )}
      <button
        type="button"
        onClick={() => setShow(false)}
        className="absolute right-5 top-5 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/60 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-black/80"
      >
        Skip <X className="h-3.5 w-3.5" />
      </button>
    </div>,
    document.body
  );
}
