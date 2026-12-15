"use client";

import { useEffect, useState } from "react";

export default function Preloader() {
  const [pct, setPct] = useState(0);
  const [fading, setFading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDone(true);
      return;
    }

    const dur = 1250;
    let start: number | null = null;
    let rafId = 0;
    let fadeTimer: ReturnType<typeof setTimeout> | undefined;

    const ease = (t: number) =>
      t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    const frame = (ts: number) => {
      if (start === null) start = ts;
      const t = Math.min((ts - start) / dur, 1);
      setPct(Math.round(ease(t) * 100));
      if (t < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        setFading(true);
        fadeTimer = setTimeout(() => setDone(true), 320);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, []);

  if (done) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading The Freak Gym"
      className={`fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-[var(--os-bg,#05070a)] text-[var(--os-text,#f0f6ff)] transition-opacity duration-300 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <style jsx>{`
        .freak-stage {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 30px;
          width: min(86vw, 340px);
        }
        .freak-logo {
          position: relative;
          width: min(56vw, 220px);
          aspect-ratio: 1;
          animation: freak-rise 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
        }
        .freak-logo img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          border-radius: 50%;
          object-fit: cover;
          display: block;
          animation: freak-beat 1.6s ease-in-out 0.9s infinite;
        }
        .freak-shine {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          overflow: hidden;
          pointer-events: none;
          animation: freak-beat 1.6s ease-in-out 0.9s infinite;
        }
        .freak-shine::after {
          content: "";
          position: absolute;
          top: -10%;
          bottom: -10%;
          width: 38%;
          left: -60%;
          background: linear-gradient(
            100deg,
            transparent,
            color-mix(in srgb, var(--os-accent-2, #7cc4ff) 55%, transparent),
            transparent
          );
          transform: skewX(-18deg);
          animation: freak-sweep 2.2s ease-in-out 1s infinite;
        }
        .freak-ring {
          position: absolute;
          inset: -14px;
          border-radius: 50%;
          background: conic-gradient(
            from 0deg,
            transparent 0 55%,
            var(--os-accent, #0a8cff) 100%
          );
          -webkit-mask: radial-gradient(
            farthest-side,
            transparent calc(100% - 5px),
            #000 calc(100% - 4px)
          );
          mask: radial-gradient(
            farthest-side,
            transparent calc(100% - 5px),
            #000 calc(100% - 4px)
          );
          animation: freak-spin 1.3s linear infinite;
          filter: drop-shadow(
            0 0 10px color-mix(in srgb, var(--os-accent, #0a8cff) 70%, transparent)
          );
        }
        .freak-ring-two {
          inset: -26px;
          opacity: 0.4;
          background: conic-gradient(
            from 180deg,
            transparent 0 70%,
            var(--os-accent-2, #7cc4ff) 100%
          );
          animation-duration: 2.4s;
          animation-direction: reverse;
        }
        .freak-glow {
          position: absolute;
          inset: -32px;
          border-radius: 50%;
          background: radial-gradient(
            circle,
            color-mix(in srgb, var(--os-accent, #0a8cff) 30%, transparent),
            transparent 65%
          );
          animation: freak-glow 1.6s ease-in-out infinite;
        }
        .freak-bar {
          width: 100%;
          height: 8px;
          background: var(--os-surface-inset, #111824);
          border-radius: 8px;
          overflow: hidden;
        }
        .freak-fill {
          height: 100%;
          background: linear-gradient(
            90deg,
            color-mix(in srgb, var(--os-accent, #0a8cff) 75%, #000),
            var(--os-accent, #0a8cff),
            var(--os-accent-2, #7cc4ff)
          );
          border-radius: 8px;
          box-shadow: 0 0 12px var(--os-accent, #0a8cff);
          transition: width 60ms linear;
        }
        .freak-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          width: 100%;
          margin-top: -16px;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.16em;
        }
        @keyframes freak-rise {
          from {
            opacity: 0;
            transform: scale(0.65) rotate(-10deg);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes freak-beat {
          0%,
          100% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.045);
          }
        }
        @keyframes freak-glow {
          0%,
          100% {
            opacity: 0.5;
            transform: scale(0.95);
          }
          50% {
            opacity: 1;
            transform: scale(1.08);
          }
        }
        @keyframes freak-spin {
          to {
            transform: rotate(360deg);
          }
        }
        @keyframes freak-sweep {
          0% {
            left: -60%;
          }
          60%,
          100% {
            left: 130%;
          }
        }
      `}</style>

      <div className="freak-stage">
        <div className="freak-logo">
          <div className="freak-glow" />
          <div className="freak-ring freak-ring-two" />
          <div className="freak-ring" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.jpg" alt="The Freak Gym logo" />
          <div className="freak-shine" />
        </div>

        <div className="freak-bar">
          <div className="freak-fill" style={{ width: `${pct}%` }} />
        </div>

        <div className="freak-row">
          <span className="text-[var(--os-accent-2,#7cc4ff)] uppercase">
            Bigger · Better · Stronger
          </span>
          <span className="tabular-nums text-[var(--os-text,#f0f6ff)]">
            {pct}%
          </span>
        </div>
      </div>
    </div>
  );
}
