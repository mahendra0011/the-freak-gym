"use client";

import { useState } from "react";
import { Calculator, MessageCircle } from "lucide-react";
import { plans } from "@/data/plans";
import { getWhatsAppUrl } from "@/data/site";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

export default function Tools() {
  const [weight, setWeight] = useState(72);
  const [height, setHeight] = useState(174);
  const bmi = Number((weight / Math.pow(height / 100, 2)).toFixed(1));
  const bmiCategory =
    bmi < 18.5
      ? {
          label: "Underweight",
          tip: "Focus on caloric surplus + Strength & Hypertrophy",
        }
      : bmi < 25
      ? {
          label: "Healthy Range",
          tip: "Ideal for Lean Muscle Gain or Athletic Conditioning",
        }
      : bmi < 30
      ? {
          label: "Overweight",
          tip: "Recommended: Fat Loss & Shred + Strength Splits",
        }
      : {
          label: "High BMI",
          tip: "Recommended: Guided Personal Training + Metabolic Circuits",
        };

  const [planIdx, setPlanIdx] = useState(1);
  const [pt, setPt] = useState(false);
  const [student, setStudent] = useState(false);

  const selectedPlan = plans[planIdx];
  const basePrice = pt ? selectedPlan.gymPtPrice : selectedPlan.gymOnlyPrice;
  const finalPrice = student ? Math.round(basePrice * 0.9) : basePrice;
  const perMonth = Math.round(finalPrice / selectedPlan.durationMonths);

  return (
    <section
      id="tools"
      className="relative border-y border-border bg-card/20 py-20 md:py-28"
    >
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <div className="mb-12">
          <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
            Interactive Fitness Tools
          </p>
          <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
            BMI &amp; Plan Calculator
          </h2>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* BMI Calculator */}
          <Card className="border-border bg-card">
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Calculator className="h-4 w-4" />
              </div>
              <CardTitle className="text-2xl uppercase">
                BMI Calculator
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-6">
              <div>
                <div className="mb-3 flex justify-between text-xs font-medium">
                  <Label className="mb-0">Weight</Label>
                  <span className="font-semibold text-foreground tabular-nums">
                    {weight} kg
                  </span>
                </div>
                <Slider
                  min={35}
                  max={150}
                  step={1}
                  value={[weight]}
                  onValueChange={([v]) => setWeight(v)}
                />
              </div>

              <div>
                <div className="mb-3 flex justify-between text-xs font-medium">
                  <Label className="mb-0">Height</Label>
                  <span className="font-semibold text-foreground tabular-nums">
                    {height} cm
                  </span>
                </div>
                <Slider
                  min={140}
                  max={210}
                  step={1}
                  value={[height]}
                  onValueChange={([v]) => setHeight(v)}
                />
              </div>

              <div className="rounded-lg border border-border bg-background/80 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground uppercase">
                    Your BMI
                  </span>
                  <Badge variant="success">{bmiCategory.label}</Badge>
                </div>
                <div className="mt-1 font-display text-5xl text-foreground tabular-nums">
                  {bmi}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {bmiCategory.tip}
                </p>

                <Button
                  asChild
                  size="sm"
                  className="mt-5 bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                >
                  <a
                    href={getWhatsAppUrl(
                      `Hi! My BMI is ${bmi} (${bmiCategory.label}). Please share a free diet & workout suggestion.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Get Free Diet Plan on WhatsApp
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Membership Estimator */}
          <Card className="border-border bg-card">
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                <Calculator className="h-4 w-4" />
              </div>
              <CardTitle className="text-2xl uppercase">
                Membership Estimator
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-6">
              <div>
                <Label className="mb-2.5">Select Duration</Label>
                <div className="grid grid-cols-3 gap-2">
                  {plans.map((p, idx) => (
                    <Button
                      key={p.id}
                      type="button"
                      variant={planIdx === idx ? "default" : "secondary"}
                      onClick={() => setPlanIdx(idx)}
                      className="font-semibold"
                    >
                      {p.durationMonths}M
                    </Button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-lg border border-border bg-background/60 px-4 py-3">
                  <Label
                    htmlFor="pt-switch"
                    className="mb-0 cursor-pointer text-xs font-medium text-foreground"
                  >
                    Personal Training
                  </Label>
                  <Switch id="pt-switch" checked={pt} onCheckedChange={setPt} />
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border bg-background/60 px-4 py-3">
                  <Label
                    htmlFor="student-switch"
                    className="mb-0 cursor-pointer text-xs font-medium text-foreground"
                  >
                    Student (10% OFF)
                  </Label>
                  <Switch
                    id="student-switch"
                    checked={student}
                    onCheckedChange={setStudent}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-border bg-background/80 p-5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-muted-foreground uppercase">
                    Estimated Total
                  </span>
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">
                    ~₹{perMonth.toLocaleString("en-IN")} / month
                  </span>
                </div>
                <div className="mt-1 font-display text-5xl text-foreground tabular-nums">
                  ₹{finalPrice.toLocaleString("en-IN")}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  *Indicative rates. Confirm ongoing seasonal offers at the Sadar
                  reception desk.
                </p>

                <Button asChild size="sm" className="mt-5">
                  <a
                    href={getWhatsAppUrl(
                      `Hi! I estimated ${selectedPlan.name} (${
                        pt ? "with PT" : "Gym Only"
                      }${student ? ", Student Discount" : ""}) ~ ₹${finalPrice}. Please share details.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Lock This Plan on WhatsApp
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
