"use client";

import Image from "next/image";
import { media } from "@/data/media";
import { Card, CardContent } from "@/components/ui/card";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import GsapStagger from "@/components/ui/GsapStagger";

const steps = [
  {
    num: "01",
    title: "Assess",
    desc: "Body composition check, mobility screen, and honest goal mapping with our head coach.",
    image: media.process.assess,
  },
  {
    num: "02",
    title: "Plan",
    desc: "Your custom training split and sustainable Indian nutrition blueprint designed for your schedule.",
    image: media.process.plan,
  },
  {
    num: "03",
    title: "Train",
    desc: "Execute with progressive overload, proper lifting mechanics, and high-energy floor coaching.",
    image: media.process.train,
  },
  {
    num: "04",
    title: "Transform",
    desc: "Monthly check-ins, strength PRs, and visible physique results that stick for life.",
    image: media.process.transform,
  },
];

export default function Process() {
  return (
    <section
      id="process"
      className="relative border-y border-border bg-white py-20 md:py-28 dark:bg-card/30"
    >
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
              How It Works
            </p>
            <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
              The 4-Step Training System
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            From your first free trial day to hitting personal records — a clear,
            repeatable system.
          </p>
        </div>

        <GsapStagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4" stagger={0.09}>
          {steps.map((step) => (
            <SpotlightCard key={step.num} className="h-full">
              <Card className="h-full overflow-hidden border-border bg-card">
              <div className="relative aspect-[16/10] w-full overflow-hidden">
                <Image
                  src={step.image}
                  alt={step.title}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent dark:from-card dark:via-transparent" />
                <span className="absolute top-3 left-3 rounded-md bg-black/75 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-md">
                  Step {step.num}
                </span>
              </div>
              <CardContent className="p-5">
                <h3 className="font-display text-2xl text-foreground uppercase">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {step.desc}
                </p>
              </CardContent>
            </Card>
            </SpotlightCard>
          ))}
        </GsapStagger>
      </div>
    </section>
  );
}
