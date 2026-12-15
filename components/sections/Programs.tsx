"use client";

import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { programs } from "@/data/programs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import FlowingMenu from "@/components/reactbits/FlowingMenu";
import GsapStagger from "@/components/ui/GsapStagger";
import { useWebsiteSections } from "@/components/providers/WebsiteProvider";

export default function Programs({
  onSelectProgram,
}: {
  onSelectProgram: (programTitle: string) => void;
}) {
  const cms = useWebsiteSections();
  const programsHeading = cms.Programs?.heading?.trim() || "Programs Built For Results";
  return (
    <section id="programs" className="relative bg-background py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <Tabs defaultValue="cards">
          <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                Training Disciplines
              </p>
              <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
                {programsHeading}
              </h2>
            </div>

            <TabsList>
              <TabsTrigger value="cards">Card View</TabsTrigger>
              <TabsTrigger value="menu">Quick Track</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="cards" className="mt-0">
            <GsapStagger className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" stagger={0.08}>
              {programs.map((prog) => (
                <SpotlightCard key={prog.id} className="h-full">
                  <Card className="group flex h-full flex-col overflow-hidden rounded-2xl border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-xl">
                    <div className="relative aspect-[16/10] w-full overflow-hidden">
                      <Image
                        src={prog.image}
                        alt={prog.title}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                      <Badge
                        variant="secondary"
                        className="absolute top-3.5 left-3.5 border-white/15 bg-black/70 text-[11px] font-semibold text-white backdrop-blur-md"
                      >
                        {prog.subtitle}
                      </Badge>
                    </div>

                    <CardContent className="flex flex-1 flex-col justify-between p-6">
                      <div>
                        <h3 className="font-display text-3xl text-foreground uppercase">
                          {prog.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                          {prog.description}
                        </p>

                        <div className="mt-5 flex flex-wrap gap-2">
                          {prog.highlights.map((h) => (
                            <Badge
                              key={h}
                              variant="outline"
                              className="text-foreground/80"
                            >
                              {h}
                            </Badge>
                          ))}
                        </div>
                      </div>

                      <div className="mt-6 border-t border-border pt-5">
                        <Button
                          variant="secondary"
                          onClick={() => onSelectProgram(prog.title)}
                          className="w-full justify-between"
                        >
                          Try This Program
                          <ArrowUpRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </SpotlightCard>
              ))}
            </GsapStagger>
          </TabsContent>

          <TabsContent value="menu" className="mt-0">
            <FlowingMenu
              items={programs.map((p) => ({
                label: p.title,
                sublabel: p.subtitle,
                image: p.image,
                onClick: () => onSelectProgram(p.title),
              }))}
            />
          </TabsContent>
        </Tabs>
      </div>
    </section>
  );
}
