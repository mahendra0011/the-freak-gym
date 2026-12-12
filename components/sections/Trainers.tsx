"use client";

import Image from "next/image";
import { Camera, Award, MessageCircle, ArrowUpRight, Medal } from "lucide-react";
import { founder } from "@/data/trainers";
import { getWhatsAppUrl } from "@/data/site";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import TiltedCard from "@/components/reactbits/TiltedCard";
import GlareHover from "@/components/reactbits/GlareHover";
import { track } from "@/lib/analytics";

export default function Trainers() {
  return (
    <section id="trainers" className="relative bg-background py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <div className="mb-12 max-w-2xl">
          <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
            Founder &amp; Head Coach
          </p>
          <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
            Meet Your Coach
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground md:text-base">
            The man behind The Freak Gym — a competitive physique athlete,
            advocate, and full-time student of the iron game.
          </p>
        </div>

        {/* Featured Founder Card */}
        <Card className="overflow-hidden border-border bg-card">
          <div className="grid lg:grid-cols-12">
            <div className="relative min-h-[420px] lg:col-span-5 lg:min-h-[580px]">
              <Image
                src={founder.photos.portrait}
                alt="Adv. Anshul Prajapati, founder and head coach of The Freak Gym Jabalpur"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent dark:from-card dark:via-card/20" />

              <Badge
                variant="success"
                className="absolute top-5 left-5 border-emerald-500/40 bg-black/80 text-emerald-400 backdrop-blur-md"
              >
                <Medal className="h-3.5 w-3.5" />
                Mr. India 2026
              </Badge>

              <div className="absolute right-5 bottom-5 left-5">
                <span className="text-xs font-semibold tracking-wider text-blue-400 uppercase dark:text-brand-soft">
                  {founder.role}
                </span>
                <h3 className="mt-1 font-display text-3xl text-white uppercase md:text-4xl dark:text-foreground">
                  {founder.displayName}
                </h3>
                <span className="mt-1 block text-xs text-zinc-300 dark:text-muted-foreground">
                  {founder.credentials}
                </span>
              </div>
            </div>

            <CardContent className="flex flex-col justify-between p-6 md:p-10 lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>Founder</Badge>
                  <Badge variant="secondary">Head Coach</Badge>
                  <Badge variant="secondary">Men&apos;s Physique Athlete</Badge>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-foreground/85 md:text-base">
                  {founder.bio}
                </p>

                <div className="mt-7 grid gap-3 sm:grid-cols-2">
                  {founder.achievements.map((item) => (
                    <SpotlightCard
                      key={item.title}
                      className="rounded-lg border border-border bg-background/60 px-4 py-3.5"
                    >
                      <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="mt-2 block font-display text-xl text-foreground uppercase">
                        {item.title}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {item.detail}
                      </span>
                    </SpotlightCard>
                  ))}
                </div>
              </div>

              <div className="mt-8">
                <div className="flex flex-wrap gap-3">
                  <Button
                    asChild
                    className="bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                  >
                    <a
                      href={getWhatsAppUrl(
                        `Hi Anshul! I'd like to book a personal training consultation at The Freak Gym.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        track("click_whatsapp", { source: "founder_card" })
                      }
                    >
                      <MessageCircle className="h-4 w-4" />
                      Book a Session
                    </a>
                  </Button>

                  <Button asChild variant="secondary">
                    <a
                      href={founder.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        track("click_instagram", { source: "founder_card" })
                      }
                    >
                      <Camera className="h-4 w-4 text-primary" />
                      {founder.instagramHandle}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>

                <p className="mt-4 text-xs text-muted-foreground">
                  More certified coaches are available on the floor. Ask at the
                  desk for a free form check or personal-training slot.
                </p>
              </div>
            </CardContent>
          </div>
        </Card>

        {/* Mr. India 2026 Feature */}
        <GlareHover className="mt-6" glareOpacity={0.14}>
        <Card className="overflow-hidden border-border bg-card">
          <div className="grid lg:grid-cols-12">
            <a
              href={founder.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative block lg:col-span-5"
            >
              <div className="relative aspect-[4/5] lg:aspect-auto lg:h-full lg:min-h-[460px]">
                <Image
                  src={founder.photos.stage}
                  alt="Anshul Prajapati competing at Elite Classic presents Mr-India 2026 in Margao, Goa"
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover object-[50%_22%] transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent lg:bg-none dark:from-card dark:lg:bg-gradient-to-r dark:lg:from-transparent dark:lg:via-transparent dark:lg:to-card" />
                <Badge
                  variant="success"
                  className="absolute top-4 left-4 border-emerald-500/40 bg-black/80 text-emerald-400 backdrop-blur-md"
                >
                  <Medal className="h-3.5 w-3.5" />
                  National Stage
                </Badge>
              </div>
            </a>

            <CardContent className="flex flex-col justify-center p-6 md:p-10 lg:col-span-7">
              <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
                Achievement · Elite Classic
              </p>
              <h3 className="mt-2 font-display text-[clamp(2rem,4vw,3.25rem)] leading-none text-foreground uppercase">
                Mr-India 2026
              </h3>
              <p className="mt-4 text-sm leading-relaxed text-foreground/80 md:text-base">
                Anshul represented Jabalpur on India&apos;s biggest amateur
                bodybuilding stage —{" "}
                <strong className="font-semibold text-foreground">
                  Elite Classic presents Mr-India 2026
                </strong>
                , India&apos;s Ultimate Bodybuilding Championship, held on 7
                February 2026 at Ana Fonte Garden, Margao, Goa.
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {[
                  "Men's Physique",
                  "7 Feb 2026",
                  "Margao, Goa",
                  "Trophies on stage",
                ].map((tag) => (
                  <Badge key={tag} variant="secondary">
                    {tag}
                  </Badge>
                ))}
              </div>

              <div className="mt-7">
                <Button asChild variant="outline">
                  <a
                    href={founder.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      track("click_instagram", { source: "mr_india_card" })
                    }
                  >
                    <Camera className="h-4 w-4 text-primary" />
                    Watch the Stage Clip
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </Button>
              </div>
            </CardContent>
          </div>
        </Card>
        </GlareHover>

        {/* Floor & Personality Strip */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              src: founder.photos.suit,
              alt: "Adv. Anshul Prajapati, founder of The Freak Gym, in a formal suit",
              label: "Advocate · Founder",
              sub: "BALLB, LLM",
            },
            {
              src: founder.photos.blazer,
              alt: "Adv. Anshul Prajapati in a blazer",
              label: "Court to Iron",
              sub: "Lawyer & Athlete",
            },
            {
              src: founder.photos.havan,
              alt: "Anniversary havan at The Freak Gym Jabalpur",
              label: "2 Years Strong",
              sub: "The Freak Gym Family",
            },
            {
              src: founder.photos.floor,
              alt: "Members training on the floor at The Freak Gym Sadar Jabalpur",
              label: "On The Floor",
              sub: "The Freak Gym, Sadar",
            },
          ].map((item) => (
            <TiltedCard key={item.label} rotateAmplitude={6} scaleOnHover={1.02}>
              <a
                href={founder.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative block overflow-hidden rounded-xl border border-border bg-card"
              >
                <div className="relative aspect-[4/5]">
                  <Image
                    src={item.src}
                    alt={item.alt}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                </div>
                <div className="absolute right-4 bottom-4 left-4">
                  <span className="block font-display text-xl text-white uppercase">
                    {item.label}
                  </span>
                  <span className="block text-xs text-zinc-300">{item.sub}</span>
                </div>
              </a>
            </TiltedCard>
          ))}
        </div>
      </div>
    </section>
  );
}
