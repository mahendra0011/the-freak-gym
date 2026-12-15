"use client";

import { useRef } from "react";
import Image from "next/image";
import { MapPin, Check } from "lucide-react";
import { useGSAP } from "@gsap/react";
import { gsap } from "@/lib/gsap";
import { site } from "@/data/site";
import { media } from "@/data/media";
import Counter from "@/components/ui/Counter";
import Reveal from "@/components/ui/Reveal";
import TileReveal from "@/components/reactbits/TileReveal";
import FadeContent from "@/components/reactbits/FadeContent";
import { useWebsiteSections } from "@/components/providers/WebsiteProvider";

export default function About() {
  const cms = useWebsiteSections();
  const aboutHeading = cms.About?.heading?.trim() || "Not just a gym. A movement.";
  const aboutSub = cms.About?.subheading?.trim();
  const sectionRef = useRef<HTMLElement>(null);
  const secondaryImgRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (secondaryImgRef.current) {
        gsap.to(secondaryImgRef.current, {
          y: -32,
          ease: "none",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top bottom",
            end: "bottom top",
            scrub: 0.5, // 1:1 scrub micro-jank dikhta hai; 0.5 se smooth
          },
        });
      }
    },
    { scope: sectionRef }
  );

  return (
    <section ref={sectionRef} id="about" className="relative bg-background py-20 md:py-28">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 md:px-10 lg:grid-cols-12 lg:gap-16">
        {/* Images */}
        <div className="relative lg:col-span-6">
          <TileReveal className="relative aspect-[4/5] w-full rounded-xl border border-border">
            <Image
              src={media.about.main}
              alt="Modern gym equipment at The Freak Gym Jabalpur"
              fill
              sizes="(max-width: 1024px) 100vw, 45vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
            <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg border border-white/10 bg-black/80 px-3 py-1.5 text-xs font-medium text-white/90">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              Above Woodland Showroom, Sadar
            </div>
          </TileReveal>

          <div
            ref={secondaryImgRef}
            className="relative -mt-16 ml-auto aspect-square w-40 overflow-hidden rounded-xl border-4 border-background shadow-xl sm:w-52 lg:-mt-24 lg:mr-8"
          >
            <Image
              src={media.about.secondary}
              alt="Free weights and strength zone"
              fill
              sizes="210px"
              className="object-cover"
            />
          </div>
        </div>

        {/* Copy */}
        <FadeContent className="lg:col-span-6">
          <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
            About the gym
          </p>

          <h2 className="mt-3 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground">
            {aboutHeading}
          </h2>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-foreground/85">
            {aboutSub ||
              "Located on the 3rd floor above Woodland Showroom on Sadar Main Road, The Freak Gym was built for Jabalpur lifters who want real iron, zero ego, and measurable progress."}
          </p>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
            First time on a gym floor or chasing a heavy PR — our coaches,
            air-conditioned space, and well-maintained equipment give you
            everything you need to stay consistent.
          </p>

          <ul className="mt-8 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {site.highlights.map((item) => (
              <li key={item} className="flex items-center gap-2.5 text-sm text-foreground/85">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10">
                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                </span>
                {item}
              </li>
            ))}
          </ul>

          <Reveal className="mt-10 grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Counter to={4.8} decimals={1} suffix="★" label="Google rating" />
            <Counter to={64} suffix="+" label="Reviews" />
            <Counter to={6} label="Days / week" />
            <Counter to={1} label="Free trial" />
          </Reveal>
        </FadeContent>
      </div>
    </section>
  );
}
