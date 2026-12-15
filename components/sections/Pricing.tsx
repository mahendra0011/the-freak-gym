"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { plans as staticPlans, planOffers, type Plan } from "@/data/plans";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import StarBorder from "@/components/reactbits/StarBorder";
import GlareHover from "@/components/reactbits/GlareHover";
import GsapStagger from "@/components/ui/GsapStagger";

type PricingPlan = Plan & { gstPercent?: number; joiningFee?: number };

export default function Pricing({
  onSelectPlan,
  plans = staticPlans,
  live = false,
}: {
  onSelectPlan: (label: string) => void;
  plans?: PricingPlan[];
  live?: boolean;
}) {
  const [mode, setMode] = useState<"gym" | "pt">("gym");
  const withPT = mode === "pt";

  const gstRates = Array.from(
    new Set(plans.map((p) => p.gstPercent ?? 0).filter((g) => g > 0))
  );
  const joiningFees = plans
    .map((p) => p.joiningFee ?? 0)
    .filter((fee) => fee > 0);
  const minJoining = joiningFees.length ? Math.min(...joiningFees) : 0;

  const offers = live
    ? [
        {
          label: "Admission Fee",
          value: minJoining
            ? `From ₹${minJoining.toLocaleString("en-IN")} (plan-wise)`
            : "Zero admission",
        },
        ...planOffers.slice(1),
      ]
    : planOffers;

  return (
    <section id="pricing" className="relative bg-background py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
              Membership Plans
            </p>
            <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
              Invest In Your Strength
            </h2>
          </div>

          <Tabs
            value={mode}
            onValueChange={(v) => setMode(v as "gym" | "pt")}
          >
            <TabsList>
              <TabsTrigger value="gym">Gym Only</TabsTrigger>
              <TabsTrigger value="pt">Gym + Personal Training</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* 3 Plan Cards */}
        <GsapStagger className="mt-12 grid gap-6 lg:grid-cols-3" stagger={0.1}>
          {plans.map((plan) => {
            const price = withPT ? plan.gymPtPrice : plan.gymOnlyPrice;
            const perMonth = Math.round(price / plan.durationMonths);
            const cardInner = (
              <SpotlightCard className="h-full">
                <Card
                  className={`relative flex h-full flex-col justify-between transition-colors ${
                    plan.popular
                      ? "border-primary/40 bg-card shadow-xl shadow-primary/10"
                      : "border-border bg-card hover:border-foreground/20"
                  }`}
                >
                  <div>
                    <CardHeader className="pb-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground uppercase">
                          {plan.durationMonths}{" "}
                          {plan.durationMonths === 1 ? "Month" : "Months"}
                        </span>
                        {plan.badge && (
                          <Badge variant={plan.popular ? "solid" : "success"}>
                            {plan.badge}
                          </Badge>
                        )}
                      </div>
                      <h3 className="mt-1 font-display text-3xl text-foreground uppercase">
                        {plan.name}
                      </h3>

                      <div className="mt-4 flex items-baseline gap-2">
                        <span className="font-display text-5xl text-foreground tabular-nums">
                          ₹{price.toLocaleString("en-IN")}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          (~₹{perMonth.toLocaleString("en-IN")}/mo)
                        </span>
                      </div>
                      {live && (
                        <p className="mt-1.5 text-[10.5px] text-muted-foreground">
                          {plan.gstPercent
                            ? `+ ${plan.gstPercent}% GST`
                            : "GST included"}
                          {plan.joiningFee
                            ? ` · + ₹${plan.joiningFee.toLocaleString("en-IN")} admission (one-time)`
                            : " · no admission fee"}
                        </p>
                      )}
                    </CardHeader>

                    <Separator />

                    <CardContent className="pt-6">
                      <ul className="space-y-3">
                        {plan.features.map((feat) => (
                          <li
                            key={feat}
                            className="flex items-start gap-3 text-sm text-foreground/85"
                          >
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span>{feat}</span>
                          </li>
                        ))}
                        {withPT && (
                          <li className="flex items-start gap-3 text-sm font-medium text-primary dark:text-blue-400">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                            <span>Dedicated 1-on-1 Certified Personal Coach</span>
                          </li>
                        )}
                      </ul>
                    </CardContent>
                  </div>

                  <CardFooter className="pt-2">
                    <Button
                      variant={plan.popular ? "default" : "secondary"}
                      size="lg"
                      className="w-full"
                      onClick={() =>
                        onSelectPlan(
                          `${plan.name} (${withPT ? "Gym + PT" : "Gym Only"} - ₹${price})`
                        )
                      }
                    >
                      Join Now
                    </Button>
                  </CardFooter>
                </Card>
              </SpotlightCard>
            );

            return plan.popular ? (
              <StarBorder key={plan.id} className="h-full">
                <GlareHover className="h-full" glareOpacity={0.14}>
                  {cardInner}
                </GlareHover>
              </StarBorder>
            ) : (
              <div key={plan.id} className="h-full">
                {cardInner}
              </div>
            );
          })}
        </GsapStagger>

        {/* Bottom Offers Strip */}
        <Card className="mt-10 border-border bg-card/70">
          <CardContent className="grid gap-4 p-5 sm:grid-cols-3">
            {offers.map((offer) => (
              <div key={offer.label} className="text-center sm:text-left">
                <span className="block text-xs font-semibold tracking-wide text-brand-soft uppercase">
                  {offer.label}
                </span>
                <span className="mt-1 block text-sm font-semibold text-foreground">
                  {offer.value}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
