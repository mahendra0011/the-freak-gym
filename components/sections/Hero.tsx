"use client";

import React, { useRef } from "react";
import Image from "next/image";
import { useGSAP } from "@gsap/react";
import {
  ArrowRight,
  Clock,
  Dumbbell,
  PlayCircle,
  Star,
  Users,
  Zap,
} from "lucide-react";
import { gsap } from "@/lib/gsap";
import { site } from "@/data/site";
import { media } from "@/data/media";
import { Button } from "@/components/ui/button";
import BlurText from "@/components/reactbits/BlurText";
import ShinyText from "@/components/reactbits/ShinyText";
import RotatingText from "@/components/reactbits/RotatingText";
import Magnet from "@/components/reactbits/Magnet";
import GradientAscii from "@/components/reactbits/GradientAscii";
import AuroraField from "@/components/fx/AuroraField";
import Floating from "@/components/fx/Floating";
import PulseHalo from "@/components/fx/PulseHalo";
import { useLang } from "@/lib/i18n";
import { useWebsiteHeroHeading } from "@/components/providers/WebsiteProvider";
import { track } from "@/lib/analytics";

export default function Hero({ onOpenTrial }: { onOpenTrial: () => void }) {
  const { t } = useLang();
  const cmsHeading = useWebsiteHeroHeading();
  const headingWords = cmsHeading ? cmsHeading.trim().split(/\s+/).filter(Boolean) : [];
  const titleA = headingWords[0] ?? t.hero.titleA;
  const titleInner = headingWords[1] ?? t.hero.titleInner;
  const titleFreak = headingWords.length > 2 ? headingWords.slice(2).join(" ") : t.hero.titleFreak;
  const heroRef = useRef<HTMLElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (bgRef.current) {
        gsap.to(bgRef.current, {
          y: -48,
          ease: "none",
          scrollTrigger: {
            trigger: heroRef.current,
            start: "top top",
            end: "bottom top",
            scrub: 0.5, // 1:1 scrub micro-jank dikhata hai; 0.5 se smooth hota hai
          },
        });
      }
    },
    { scope: heroRef }
  );

  return (
    <section
      id="hero"
      ref={heroRef}
      className="relative flex min-h-[94svh] items-center overflow-hidden bg-background pt-24 pb-16"
    >
      {/* Background gym floor + blue LED atmosphere */}
      <div ref={bgRef} className="pointer-events-none absolute inset-0 scale-105">
        <Image
          src={media.hero.background}
          alt="The Freak Gym Jabalpur training floor"
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-15 dark:opacity-35 brightness-[.85] dark:brightness-[.58] contrast-[1.08]"
        />
        {media.hero.reel && (
          <video
            src={media.hero.reel}
            poster={media.hero.reelPoster || media.hero.background}
            autoPlay
            muted
            loop
            playsInline
            preload="none"
            className="absolute inset-0 h-full w-full object-cover opacity-15 dark:opacity-35 brightness-[.85] dark:brightness-[.58]"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/90 to-background/40 dark:via-background/85 dark:to-background/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/70" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_60%_at_72%_40%,rgba(37,99,235,0.12),transparent)] dark:bg-[radial-gradient(ellipse_55%_60%_at_72%_40%,rgba(37,99,235,0.28),transparent)]" />
        <AuroraField intensity={0.75} />
        <GradientAscii className="opacity-40" />
      </div>

      {/* Bottom-left curved blue accent line */}
      <svg
        aria-hidden="true"
        viewBox="0 0 600 80"
        fill="none"
        className="pointer-events-none absolute bottom-0 left-0 z-10 h-12 w-[380px] opacity-80 md:h-16 md:w-[540px]"
      >
        <path
          d="M0 12 C 180 12, 340 52, 600 78"
          stroke="url(#hero-curve)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <defs>
          <linearGradient id="hero-curve" x1="0" y1="0" x2="600" y2="80" gradientUnits="userSpaceOnUse">
            <stop stopColor="#3b82f6" />
            <stop offset="1" stopColor="#2563eb" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {/* Content */}
      <div className="relative z-10 mx-auto w-full max-w-7xl px-5 md:px-10">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Left Column */}
          <div className="lg:col-span-7">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card/90 px-4 py-1.5 text-xs font-medium text-foreground shadow-sm">
              <Zap className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <ShinyText text="Transform Your Body" speed={4.5} />
            </div>

            <h1 className="font-display text-[clamp(3.35rem,7.4vw,6.4rem)] font-extrabold italic leading-[0.9] tracking-tight text-foreground uppercase">
              <BlurText text={titleA} delay={65} />
              <span className="mt-1 block">
                <BlurText text={titleInner} delay={65} />{" "}
                <span className="relative inline-block text-primary">
                  {titleFreak}
                  {/* Brush stroke underline */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 260 18"
                    fill="none"
                    className="absolute -bottom-2 left-0 w-full"
                  >
                    <path
                      d="M3 13 C 75 4, 185 3, 257 10"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </span>
            </h1>

            <p className="mt-7 max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">
              {t.hero.desc}
            </p>

            <div className="mt-3.5 flex items-center gap-2 text-sm text-muted-foreground">
              <span>Built for</span>
              <RotatingText
                texts={[
                  "Strength & Power",
                  "Bodybuilding",
                  "Fat Loss & Shred",
                  "Athletic Conditioning",
                ]}
                className="rounded-md bg-primary/10 px-2.5 py-0.5 font-semibold text-primary dark:text-blue-400"
              />
            </div>

            {/* CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Magnet strength={0.22}>
                <Button
                  size="lg"
                  onClick={() => {
                    track("open_trial_modal", { source: "hero" });
                    onOpenTrial();
                  }}
                  className="group rounded-full px-7 shadow-[0_10px_32px_-8px_rgba(37,99,235,0.85)]"
                >
                  {t.hero.trial}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Button>
              </Magnet>

              <Button
                asChild
                variant="outline"
                size="lg"
                className="rounded-full border-border bg-card/60 px-7 backdrop-blur-md"
              >
                <a href="#pricing">
                  <PlayCircle className="h-4 w-4 text-primary" />
                  {t.hero.plans}
                </a>
              </Button>
            </div>

            {/* Bottom 3-Column Icon Stats */}
            <div className="mt-12 grid max-w-2xl grid-cols-1 gap-5 sm:grid-cols-3">
              <a
                href={site.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/35 bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                  <Dumbbell className="h-4 w-4" />
                </span>
                <div>
                  <span className="flex items-center gap-1 text-sm font-bold text-foreground tabular-nums">
                    {site.rating.value}
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Google Reviews ({site.rating.count})
                  </span>
                </div>
              </a>

              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/35 bg-primary/10 text-primary">
                  <Users className="h-4 w-4" />
                </span>
                <div>
                  <span className="block text-sm font-bold text-foreground">
                    {t.hero.certified}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {t.hero.certifiedSub}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/35 bg-primary/10 text-primary">
                  <Clock className="h-4 w-4" />
                </span>
                <div>
                  <span className="block text-sm font-bold text-foreground">
                    {t.hero.open}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {t.hero.openSub}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Seamless Blended Athlete Portrait */}
          <div className="relative hidden lg:col-span-5 lg:block">
            <Floating y={12} duration={7}>
              <div className="relative mx-auto w-full max-w-[460px]">
                <PulseHalo className="rounded-2xl" />
                <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl shadow-2xl dark:rounded-none dark:shadow-none">
                <Image
                  src={media.hero.athlete}
                  alt="Adv. Anshul Prajapati, Mr. India 2026 and founder of The Freak Gym Jabalpur"
                  fill
                  priority
                  sizes="(max-width: 1024px) 0px, 38vw"
                  className="object-cover object-top"
                />
                {/* Seamless edge fades in Dark Mode, clean bottom scrim in Light Mode */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent dark:from-background dark:via-transparent dark:to-background/40" />
                <div className="hidden dark:block absolute inset-0 bg-gradient-to-r from-background via-transparent to-background/60" />

                <div className="absolute right-5 bottom-5 left-5 flex items-end justify-between gap-3">
                  <div>
                    <p className="font-display text-2xl tracking-wide text-white uppercase">
                      Anshul Prajapati
                    </p>
                    <p className="text-xs text-zinc-300">
                      Founder &amp; Head Coach · Mr. India 2026
                    </p>
                  </div>
                </div>
              </div>
              </div>
            </Floating>
          </div>
        </div>
      </div>
    </section>
  );
}
