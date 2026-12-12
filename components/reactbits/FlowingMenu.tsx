"use client";

import React, { useState } from "react";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";

export interface FlowingMenuItem {
  label: string;
  sublabel?: string;
  image: string;
  onClick?: () => void;
}

export default function FlowingMenu({ items }: { items: FlowingMenuItem[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {items.map((item, idx) => {
        const isHovered = hoveredIdx === idx;
        return (
          <button
            key={item.label}
            type="button"
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            onClick={item.onClick}
            className="group relative flex w-full cursor-pointer items-center justify-between overflow-hidden border-b border-border px-5 py-5 text-left transition-colors last:border-b-0 md:px-8 md:py-6"
          >
            <div className="relative z-10 flex items-baseline gap-4">
              <span className="text-xs font-semibold text-primary tabular-nums">
                0{idx + 1}
              </span>
              <span className="font-display text-2xl text-foreground uppercase transition-opacity duration-200 md:text-4xl group-hover:opacity-0">
                {item.label}
              </span>
            </div>

            <div className="relative z-10 flex items-center gap-3 group-hover:opacity-0 transition-opacity duration-200">
              {item.sublabel && (
                <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                  {item.sublabel}
                </span>
              )}
              <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
            </div>

            {/* Flowing marquee overlay on hover */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 flex items-center bg-primary text-primary-foreground transition-all duration-300 ease-out ${
                isHovered ? "visible translate-y-0" : "invisible translate-y-full"
              }`}
            >
              <div className="animate-marquee flex w-max items-center gap-6">
                {Array.from({ length: 6 }).map((_, copyIdx) => (
                  <div key={copyIdx} className="flex items-center gap-6">
                    <span className="font-display text-2xl uppercase md:text-4xl">
                      {item.label}
                    </span>
                    <div className="relative h-10 w-20 overflow-hidden rounded-full border border-white/30">
                      <Image
                        src={item.image}
                        alt=""
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
