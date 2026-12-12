"use client";

import { useEffect, useRef, useState } from "react";
import { Gift, X, ArrowRight } from "lucide-react";
import { track } from "@/lib/analytics";

const DISMISS_KEY = "freak-offer-dismissed";
const DAY = 24 * 60 * 60 * 1000;

function useCountdown() {
  const [left, setLeft] = useState({ d: 0, h: 0, m: 0, s: 0 });

  useEffect(() => {
    const endOfMonth = () => {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    };
    const target = endOfMonth().getTime();

    const tick = () => {
      const diff = Math.max(0, target - Date.now());
      setLeft({
        d: Math.floor(diff / DAY),
        h: Math.floor((diff % DAY) / 3_600_000),
        m: Math.floor((diff % 3_600_000) / 60_000),
        s: Math.floor((diff % 60_000) / 1000),
      });
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  return left;
}

export default function OfferPopup({
  onOpenTrial,
}: {
  onOpenTrial: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const fired = useRef(false);
  const countdown = useCountdown();

  useEffect(() => {
    const last = Number(window.localStorage.getItem(DISMISS_KEY) || 0);
    if (Date.now() - last < DAY) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDismissed(false);

    const show = () => {
      if (fired.current) return;
      fired.current = true;
      setOpen(true);
    };

    const timer = setTimeout(show, 20000);
    const onLeave = (e: MouseEvent) => {
      if (e.clientY <= 0) show();
    };
    document.addEventListener("mouseout", onLeave);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("mouseout", onLeave);
    };
  }, []);

  if (dismissed || !open) return null;

  const close = () => {
    setOpen(false);
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  };

  const cells = [
    { v: countdown.d, l: "Days" },
    { v: countdown.h, l: "Hrs" },
    { v: countdown.m, l: "Min" },
    { v: countdown.s, l: "Sec" },
  ];

  return (
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label="Limited offer"
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#0a8cff]/40 bg-[#0b0f14] p-7 shadow-[0_0_80px_rgba(10,140,255,0.25)] md:p-9"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full opacity-40 blur-3xl"
          style={{ background: "radial-gradient(circle,#0a8cff,transparent 70%)" }}
        />
        <button
          onClick={close}
          aria-label="Dismiss offer"
          className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-white/70 transition hover:border-[#0a8cff] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <span className="inline-flex items-center gap-2 rounded-full bg-[#0a8cff]/15 px-3 py-1 font-accent text-[11px] font-bold tracking-widest text-[#0a8cff] uppercase">
          <Gift className="h-3.5 w-3.5" /> Limited Offer
        </span>
        <h3 className="mt-4 font-display text-4xl leading-none uppercase text-white">
          Zero Admission Fee
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-[#8a96a3]">
          Join this month and get <span className="text-white">₹0 admission fee</span> +
          a free body-composition assessment. Offer ends at month end.
        </p>

        <div className="mt-5 grid grid-cols-4 gap-2">
          {cells.map((c) => (
            <div
              key={c.l}
              className="rounded-xl border border-white/10 bg-[#05070a] py-2 text-center"
            >
              <span className="block font-display text-2xl text-white tabular-nums">
                {String(c.v).padStart(2, "0")}
              </span>
              <span className="block font-accent text-[9px] tracking-widest text-[#8a96a3] uppercase">
                {c.l}
              </span>
            </div>
          ))}
        </div>

        <button
          onClick={() => {
            track("open_trial_modal", { source: "offer_popup" });
            close();
            onOpenTrial();
          }}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-[#0a8cff] px-6 py-3.5 font-accent text-xs font-bold tracking-wider text-white uppercase transition hover:bg-[#0077e6]"
        >
          Claim Offer <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
