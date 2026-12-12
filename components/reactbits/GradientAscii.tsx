"use client";

import { useEffect, useRef } from "react";
import { scrollState } from "@/lib/scrollState";

interface GradientAsciiProps {
  className?: string;
  chars?: string;
}

export default function GradientAscii({
  className = "",
  chars = ".:+*#@",
}: GradientAsciiProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let t = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      const { width, height } = canvas;
      const scrolling = scrollState.isScrolling;

      // While the user is actively scrolling, skip the expensive per-frame
      // fillText loop so the main thread stays free for the scroll itself.
      if (!scrolling && !reduced) {
        ctx.clearRect(0, 0, width, height);

        const cell = 18;
        const cols = Math.ceil(width / cell);
        const rows = Math.ceil(height / cell);
        const isDark = document.documentElement.classList.contains("dark");

        ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const wave =
              Math.sin(c * 0.16 + t * 0.9) * Math.cos(r * 0.18 - t * 0.6) +
              Math.sin((c + r) * 0.08 + t * 0.5);
            const norm = (wave + 2) / 4;
            const idx = Math.min(
              chars.length - 1,
              Math.max(0, Math.floor(norm * chars.length))
            );
            const alpha = 0.05 + norm * 0.14;
            ctx.fillStyle = isDark
              ? `rgba(59, 130, 246, ${alpha})`
              : `rgba(37, 99, 235, ${alpha * 0.75})`;
            ctx.fillText(
              chars[idx],
              c * cell + cell / 2,
              r * cell + cell / 2
            );
          }
        }
        t += 0.02;
      }

      if (!reduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      window.removeEventListener("resize", resize);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [chars]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
