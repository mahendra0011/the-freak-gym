"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface StarBorderProps {
  children: React.ReactNode;
  className?: string;
  color?: string;
  speed?: string;
}

export default function StarBorder({
  children,
  className = "",
  color = "#2563eb",
  speed = "5s",
}: StarBorderProps) {
  return (
    <div className={cn("relative overflow-hidden rounded-xl p-[1.5px]", className)}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-100%] animate-spin"
        style={{
          animationDuration: speed,
          background: `conic-gradient(from 0deg, transparent 0deg, transparent 290deg, ${color} 340deg, transparent 360deg)`,
        }}
      />
      <div className="relative h-full w-full rounded-[11px] bg-card">
        {children}
      </div>
    </div>
  );
}
