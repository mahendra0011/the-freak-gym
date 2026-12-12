"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PrismCarouselProps<T> {
  items: T[];
  renderItem: (item: T, isActive: boolean) => React.ReactNode;
  className?: string;
}

export default function PrismCarousel<T>({
  items,
  renderItem,
  className = "",
}: PrismCarouselProps<T>) {
  const [active, setActive] = useState(0);

  const prev = () => setActive((i) => (i - 1 + items.length) % items.length);
  const next = () => setActive((i) => (i + 1) % items.length);

  return (
    <div className={`relative ${className}`}>
      <div
        className="relative flex min-h-[380px] items-center justify-center overflow-hidden py-4 md:min-h-[440px]"
        style={{ perspective: "1200px" }}
      >
        {items.map((item, idx) => {
          let offset = idx - active;
          if (offset > items.length / 2) offset -= items.length;
          if (offset < -items.length / 2) offset += items.length;

          const isActive = offset === 0;
          const absOffset = Math.abs(offset);
          const visible = absOffset <= 1;

          return (
            <motion.div
              key={idx}
              onClick={() => !isActive && setActive(idx)}
              animate={{
                x: offset * 240,
                scale: isActive ? 1 : 0.84,
                rotateY: offset * -16,
                zIndex: isActive ? 20 : 10 - absOffset,
                opacity: visible ? (isActive ? 1 : 0.65) : 0,
              }}
              transition={{ type: "spring", stiffness: 220, damping: 24 }}
              className={`absolute w-[240px] sm:w-[270px] ${
                isActive ? "cursor-default" : "cursor-pointer"
              }`}
              style={{ transformStyle: "preserve-3d" }}
            >
              {renderItem(item, isActive)}
            </motion.div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={prev}
          aria-label="Previous slide"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="flex gap-1.5">
          {items.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setActive(idx)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === active ? "w-6 bg-primary" : "w-1.5 bg-border hover:bg-muted-foreground"
              }`}
            />
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={next}
          aria-label="Next slide"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
