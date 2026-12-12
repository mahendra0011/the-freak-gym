"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";

interface GlareHoverProps {
  children: React.ReactNode;
  className?: string;
  glareOpacity?: number;
}

export default function GlareHover({
  children,
  className = "",
  glareOpacity = 0.22,
}: GlareHoverProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn("relative overflow-hidden rounded-xl", className)}
    >
      {children}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 transition-transform duration-700 ease-out"
        style={{
          background: `linear-gradient(115deg, transparent 25%, rgba(255,255,255,${glareOpacity}) 50%, transparent 75%)`,
          transform: hovered ? "translateX(120%)" : "translateX(-120%)",
        }}
      />
    </div>
  );
}
