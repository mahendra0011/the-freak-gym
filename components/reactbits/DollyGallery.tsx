"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface DollyItem {
  id: string;
  image: string;
  title: string;
  zone: string;
}

export default function DollyGallery({
  items,
  onSelect,
}: {
  items: DollyItem[];
  onSelect?: (index: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  const scrollTo = (idx: number) => {
    const clamped = Math.max(0, Math.min(items.length - 1, idx));
    setActiveIdx(clamped);
    const track = trackRef.current;
    if (!track) return;
    const child = track.children[clamped] as HTMLElement | undefined;
    if (child) {
      child.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  };

  return (
    <div className="relative">
      <div
        ref={trackRef}
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item, idx) => {
          const isActive = idx === activeIdx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveIdx(idx);
                onSelect?.(idx);
              }}
              className={`group relative aspect-[16/10] w-[82vw] shrink-0 snap-center cursor-pointer overflow-hidden rounded-xl border bg-card text-left transition-all duration-300 sm:w-[460px] md:w-[540px] ${
                isActive
                  ? "border-primary/60 shadow-lg shadow-primary/10"
                  : "border-border opacity-85 hover:opacity-100"
              }`}
            >
              <Image
                src={item.image}
                alt={item.title}
                fill
                sizes="(max-width: 640px) 82vw, 540px"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <div className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 text-white opacity-0 backdrop-blur-md transition group-hover:opacity-100">
                <Maximize2 className="h-4 w-4" />
              </div>
              <div className="absolute bottom-4 left-4">
                <span className="block text-[11px] font-semibold tracking-wider text-blue-400 uppercase">
                  {item.zone}
                </span>
                <span className="font-display text-2xl text-white uppercase">
                  {item.title}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex gap-1.5">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              aria-label={`View ${item.title}`}
              onClick={() => scrollTo(idx)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === activeIdx ? "w-6 bg-primary" : "w-1.5 bg-border hover:bg-muted-foreground"
              }`}
            />
          ))}
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => scrollTo(activeIdx - 1)}
            disabled={activeIdx === 0}
            aria-label="Previous photo"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => scrollTo(activeIdx + 1)}
            disabled={activeIdx === items.length - 1}
            aria-label="Next photo"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
