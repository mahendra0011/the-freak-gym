"use client";

import Image from "next/image";
import { Play, Camera, ArrowUpRight } from "lucide-react";
import { reels } from "@/data/reels";
import { site } from "@/data/site";
import { Button } from "@/components/ui/button";
import { useWebsiteSections } from "@/components/providers/WebsiteProvider";

export default function Reels() {
  const cms = useWebsiteSections();
  const reelsHeading = cms.Reels?.heading?.trim() || "Straight From The Floor";
  return (
    <section
      id="reels"
      className="relative border-b border-border bg-card/20 py-20 md:py-28"
    >
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
              Instagram Reels
            </p>
            <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
              {reelsHeading}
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

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {reels.slice(0, 3).map((reel) => (
            <a
              key={reel.title}
              href={reel.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative block aspect-[4/5] overflow-hidden rounded-2xl border border-border bg-card shadow-lg transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-xl"
            >
              <Image
                src={reel.image}
                alt={`${reel.title} — The Freak Gym Instagram reel`}
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <span className="absolute top-1/2 left-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/55 text-white backdrop-blur-md transition duration-300 group-hover:scale-110 group-hover:border-primary group-hover:bg-primary">
                <Play className="h-5 w-5 fill-current" />
              </span>
              <div className="absolute right-4 bottom-4 left-4">
                <span className="block font-display text-xl leading-tight text-white uppercase">
                  {reel.title}
                </span>
                <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-white/75 group-hover:text-white">
                  Watch on Instagram
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
