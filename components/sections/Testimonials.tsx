"use client";

import useEmblaCarousel from "embla-carousel-react";
import { Star, ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { testimonials } from "@/data/testimonials";
import { site } from "@/data/site";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function Testimonials() {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, align: "start" });

  return (
    <section
      id="testimonials"
      className="relative border-t border-border bg-card/20 py-20 md:py-28"
    >
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
              Member Reviews
            </p>
            <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
              4.8★ On Google
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <Button asChild variant="secondary" size="sm">
              <a href={site.mapsUrl} target="_blank" rel="noopener noreferrer">
                Read {site.rating.count} Google Reviews
                <ExternalLink className="h-3.5 w-3.5 text-primary" />
              </a>
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => emblaApi?.scrollPrev()}
              aria-label="Previous testimonial"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => emblaApi?.scrollNext()}
              aria-label="Next testimonial"
            >
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="overflow-hidden" ref={emblaRef}>
          <div className="flex gap-5">
            {testimonials.map((t) => (
              <Card
                key={t.id}
                className="min-w-0 flex-[0_0_100%] border-border bg-card md:flex-[0_0_48%] lg:flex-[0_0_32%]"
              >
                <CardContent className="flex h-full flex-col justify-between p-6 md:p-7">
                  <div>
                    <div className="flex gap-1">
                      {Array.from({ length: t.rating }).map((_, idx) => (
                        <Star
                          key={idx}
                          className="h-4 w-4 fill-amber-400 text-amber-400"
                        />
                      ))}
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-foreground/90 md:text-base">
                      &ldquo;{t.quote}&rdquo;
                    </p>
                  </div>
                  <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary ring-1 ring-primary/25">
                        {t.name
                          .split(" ")
                          .map((p) => p[0])
                          .join("")
                          .slice(0, 2)}
                      </span>
                      <div>
                        <span className="block font-display text-lg leading-tight text-foreground uppercase">
                          {t.name}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t.tag}
                        </span>
                      </div>
                    </div>
                    <span className="rounded-full border border-border bg-background/60 px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      Verified
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
