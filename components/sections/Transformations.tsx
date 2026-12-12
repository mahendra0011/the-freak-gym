"use client";

import Image from "next/image";
import { MoveRight, Star } from "lucide-react";
import { media } from "@/data/media";
import { site } from "@/data/site";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import TileReveal from "@/components/reactbits/TileReveal";
import FadeContent from "@/components/reactbits/FadeContent";

export default function Transformations() {
  return (
    <section
      id="inside"
      className="relative border-y border-border bg-white py-20 md:py-28 dark:bg-card/30"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 md:px-10 lg:grid-cols-12">
        <div className="relative lg:col-span-7">
          <TileReveal className="relative aspect-[4/3] rounded-xl border border-border">
            <Image
              src={media.about.main}
              alt="The Freak Gym Sadar Jabalpur blue-lit strength floor"
              fill
              sizes="(max-width: 1024px) 100vw, 55vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
            <span className="absolute bottom-4 left-4 rounded-lg border border-white/10 bg-black/70 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md">
              Actual gym photo · Sadar, Jabalpur
            </span>
          </TileReveal>

          <div className="absolute -right-3 -bottom-6 hidden w-44 overflow-hidden rounded-xl border-4 border-background shadow-2xl md:block">
            <div className="relative aspect-[3/4]">
              <Image
                src={media.gallery.g5}
                alt="Bigger Better Stronger wall at The Freak Gym"
                fill
                sizes="180px"
                className="object-cover"
              />
            </div>
          </div>
        </div>

        <FadeContent className="lg:col-span-5">
          <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
            Inside The Floor
          </p>
          <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
            Real Iron. Real Energy.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base">
            Every photo on this site is from our actual training floor in Sadar —
            EVAST machines, free weights, stair climber, air-conditioned space,
            and the wall that reminds you why you came.
          </p>

          <Card className="mt-7 border-border bg-card">
            <CardContent className="p-5">
              <div className="flex gap-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className="h-4 w-4 fill-amber-400 text-amber-400"
                  />
                ))}
              </div>
              <p className="mt-3 text-sm leading-relaxed text-foreground/90 italic">
                &ldquo;Great vibe and experience for people with serious lifting
                and other goals.&rdquo;
              </p>
              <span className="mt-3 block text-xs font-medium text-muted-foreground">
                Google Review · {site.rating.value}★ / {site.rating.count} reviews
              </span>
            </CardContent>
          </Card>

          <Button asChild variant="secondary" className="mt-7">
            <a href="#gallery">
              See the Full Gallery
              <MoveRight className="h-4 w-4 text-primary" />
            </a>
          </Button>
        </FadeContent>
      </div>
    </section>
  );
}
