"use client";

import { Clock, MapPin } from "lucide-react";
import { site } from "@/data/site";
import { useIsOpen } from "@/hooks/useIsOpen";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

const weekHours = [
  { day: "Monday – Saturday", hours: site.hours.monSat, note: "Full Access" },
  { day: "Sunday", hours: site.hours.sun, note: "Morning Session" },
];

export default function Timings() {
  const status = useIsOpen();

  return (
    <section id="timings" className="relative bg-background py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <Card className="border-border bg-card">
          <CardContent className="grid items-center gap-10 p-6 md:p-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
                  Gym Hours (IST)
                </span>
                {status && (
                  <Badge variant={status.open ? "success" : "secondary"}>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        status.open ? "bg-emerald-400" : "bg-zinc-500"
                      }`}
                    />
                    {status.label}
                  </Badge>
                )}
              </div>

              <h2 className="mt-3 font-display text-[clamp(2rem,4vw,3.5rem)] leading-[1.02] text-foreground uppercase">
                Train On Your Schedule
              </h2>

              <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{site.address}</span>
              </p>
            </div>

            <div className="space-y-3 lg:col-span-6">
              {weekHours.map((row) => (
                <div
                  key={row.day}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-5 py-4"
                >
                  <div className="flex items-center gap-3">
                    <Clock className="h-5 w-5 text-primary" />
                    <div>
                      <span className="block font-display text-xl text-foreground uppercase">
                        {row.day}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {row.note}
                      </span>
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums md:text-base">
                    {row.hours}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
