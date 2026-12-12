"use client";

import { useState } from "react";
import { scheduleSlots, type ScheduleSlot } from "@/data/schedule";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const days: ScheduleSlot["day"][] = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
];
const types = ["All", "Strength", "HIIT", "Cardio", "Functional"] as const;

export default function Schedule({
  onBookSlot,
}: {
  onBookSlot: (label: string) => void;
}) {
  const [selectedDay, setSelectedDay] = useState<ScheduleSlot["day"]>("Mon");
  const [selectedType, setSelectedType] = useState<string>("All");

  const filtered = scheduleSlots.filter(
    (s) =>
      s.day === selectedDay &&
      (selectedType === "All" || s.type === selectedType)
  );

  return (
    <section id="schedule" className="relative bg-background py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
              Weekly Batches
            </p>
            <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
              Training Schedule
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {types.map((t) => (
              <Button
                key={t}
                size="sm"
                variant={selectedType === t ? "default" : "secondary"}
                onClick={() => setSelectedType(t)}
              >
                {t}
              </Button>
            ))}
          </div>
        </div>

        {/* Radix Day Tabs */}
        <Tabs
          value={selectedDay}
          onValueChange={(v) => setSelectedDay(v as ScheduleSlot["day"])}
          className="mb-8"
        >
          <TabsList className="grid w-full grid-cols-7 overflow-x-auto">
            {days.map((d) => (
              <TabsTrigger key={d} value={d} className="font-display text-lg uppercase">
                {d}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {/* Slots */}
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.length === 0 ? (
            <Card className="col-span-full border-border bg-card">
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                No {selectedType} batch scheduled on {selectedDay}. Open gym
                floor remains accessible during regular hours.
              </CardContent>
            </Card>
          ) : (
            filtered.map((slot) => (
              <Card
                key={slot.id}
                className="border-border bg-card transition-colors hover:border-white/20"
              >
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <Badge variant="success" className="tabular-nums">
                        {slot.time}
                      </Badge>
                      <Badge variant="secondary">{slot.type}</Badge>
                    </div>
                    <h3 className="mt-2 font-display text-2xl text-foreground uppercase">
                      {slot.className}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Coach: {slot.trainer}
                    </p>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      onBookSlot(`${slot.day} ${slot.time} - ${slot.className}`)
                    }
                  >
                    Book Slot
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
