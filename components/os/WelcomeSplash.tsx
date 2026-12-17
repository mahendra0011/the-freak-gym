"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export default function WelcomeSplash() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (!sessionStorage.getItem("freak:welcome_shown")) {
        sessionStorage.setItem("freak:welcome_shown", "1");
        setShow(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  if (!show || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black">
      <video
        src="/videos/welcome-intro.mp4"
        autoPlay
        muted
        playsInline
        onEnded={() => setShow(false)}
        className="h-full w-full object-contain"
      />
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
