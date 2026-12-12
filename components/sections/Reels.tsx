"use client";

import Image from "next/image";
import { Play, Camera, ArrowUpRight } from "lucide-react";
import { reels } from "@/data/reels";
import { site } from "@/data/site";
import { Button } from "@/components/ui/button";
import PrismCarousel from "@/components/reactbits/PrismCarousel";

export default function Reels() {
  return (
    <section
      id="reels"
      className="relative border-b border-border bg-white py-20 md:py-28 dark:bg-card/20"
    >
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
              Instagram Reels
            </p>
            <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
              Straight From The Floor
            </h2>
          </div>
          <Button asChild variant="secondary">
            <a href={site.instagram} target="_blank" rel="noopener noreferrer">
              <Camera className="h-4 w-4 text-primary" />
              Follow {site.instagramHandle}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </Button>
        </div>

        <PrismCarousel
          items={reels}
          renderItem={(reel, isActive) => (
            <a
              href={isActive ? reel.href : undefined}
              onClick={(e) => {
                if (!isActive) e.preventDefault();
              }}
              target={isActive ? "_blank" : undefined}
              rel={isActive ? "noopener noreferrer" : undefined}
              className="group relative block aspect-[9/16] overflow-hidden rounded-xl border border-border bg-card shadow-xl"
            >
              <Image
                src={reel.image}
                alt={`${reel.title} — The Freak Gym Instagram reel`}
                fill
                sizes="270px"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/30" />
              <span className="absolute top-1/2 left-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/60 text-white backdrop-blur-md transition group-hover:scale-110 group-hover:border-primary group-hover:bg-primary">
                <Play className="h-5 w-5 fill-current" />
              </span>
              <div className="absolute right-3.5 bottom-3.5 left-3.5">
                <span className="block font-display text-xl leading-tight text-white uppercase">
                  {reel.title}
                </span>
                <span className="mt-1 block text-xs font-medium text-blue-400">
                  Watch on Instagram
                </span>
              </div>
            </a>
          )}
        />
      </div>
    </section>
  );
}
