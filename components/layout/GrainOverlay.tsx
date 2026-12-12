"use client";

export default function GrainOverlay() {
  return (
    <div
      aria-hidden="true"
      className="grain-bg pointer-events-none fixed inset-0 z-[90] opacity-[0.045] mix-blend-overlay"
    />
  );
}
