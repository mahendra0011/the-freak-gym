"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import { MoveHorizontal } from "lucide-react";

export default function CompareSlider({
  beforeImage,
  afterImage,
  alt,
}: {
  beforeImage: string;
  afterImage: string;
  alt: string;
}) {
  const [pos, setPos] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const updatePos = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPos(Math.max(4, Math.min(96, pct)));
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updatePos(e.clientX);
      }}
      onPointerMove={(e) => {
        if (dragging.current) updatePos(e.clientX);
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f14] select-none touch-none cursor-ew-resize"
    >
      {/* After image (base) */}
      <Image
        src={afterImage}
        alt={`${alt} after`}
        fill
        sizes="(max-width: 768px) 100vw, 50vw"
        className="object-cover"
      />

      {/* Before image (clipped) */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
      >
        <Image
          src={beforeImage}
          alt={`${alt} before`}
          fill
          sizes="(max-width: 768px) 100vw, 50vw"
          className="object-cover grayscale contrast-125"
        />
        <span className="absolute top-4 left-4 rounded-full bg-black/75 px-3 py-1 font-accent text-xs tracking-widest text-white uppercase backdrop-blur-md">
          BEFORE
        </span>
      </div>

      <span className="absolute top-4 right-4 rounded-full bg-[#0a8cff] px-3 py-1 font-accent text-xs font-bold tracking-widest text-white uppercase">
        AFTER
      </span>

      {/* Divider line & handle */}
      <div
        className="absolute top-0 bottom-0 w-0.5 bg-[#0a8cff] shadow-[0_0_16px_#0a8cff]"
        style={{ left: `${pos}%` }}
      >
        <div className="absolute top-1/2 left-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#0a8cff] text-white shadow-lg">
          <MoveHorizontal className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
