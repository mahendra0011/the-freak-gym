"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ACTIVITY_FACTORS,
  bmi,
  bmiCategory,
  bodyFatNavy,
  calculateTargets,
  caloriesBurned,
  goalDate,
  goalWeeks,
  idealWeight,
  oneRm,
  type ActivityLevel,
  type Goal,
  type Sex,
} from "@/lib/os/nutrition";
import { formatDateIST } from "@/lib/os/format";
import { todayIST } from "@/lib/os/membership";
import { cn } from "@/lib/utils";

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

function num(v: string, fallback = 0): number {
  const clean = v.trim();
  if (clean === "") return fallback;
  const n = Number(clean);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
      <p className="text-[10px] font-semibold tracking-wide text-white/40 uppercase">{label}</p>
      <p className="mt-1.5 font-display text-2xl tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-[11px] text-white/40">{sub}</p>}
    </div>
  );
}

export default function CalculatorsPage() {
  const [sex, setSex] = useState<Sex>("male");
  const [age, setAge] = useState("25");
  const [weight, setWeight] = useState("78");
  const [height, setHeight] = useState("175");
  const [activity, setActivity] = useState<ActivityLevel>("moderate");
  const [goal, setGoal] = useState<Goal>("fat_loss");
  const [bodyFat, setBodyFat] = useState("");
  const [conditions, setConditions] = useState("");
  const [targetWeight, setTargetWeight] = useState("72");

  const [neck, setNeck] = useState("38");
  const [waist, setWaist] = useState("88");
  const [hip, setHip] = useState("98");

  const [liftWeight, setLiftWeight] = useState("60");
  const [reps, setReps] = useState("8");
  const [met, setMet] = useState("8");
  const [minutes, setMinutes] = useState("60");

  const bodyFatNum = bodyFat.trim() === "" ? undefined : num(bodyFat);
  const targets = useMemo(
    () =>
      calculateTargets({
        sex,
        weightKg: num(weight, 70),
        heightCm: num(height, 170),
        age: num(age, 25),
        activity,
        goal,
        bodyFatPct: bodyFatNum && bodyFatNum > 0 && bodyFatNum < 60 ? bodyFatNum : undefined,
        conditions,
      }),
    [sex, weight, height, age, activity, goal, bodyFatNum, conditions]
  );
  const macroKcal = targets.proteinG * 4 + targets.carbsG * 4 + targets.fatG * 9;
  const share = (kcal: number) => (macroKcal > 0 ? Math.round((kcal / macroKcal) * 100) : 0);

  const bmiVal = bmi(num(weight, 70), num(height, 170));
  const ibw = idealWeight(sex, num(height, 170));
  const bfNavy = bodyFatNavy(sex, num(height, 170), num(neck, 38), num(waist, 88), num(hip, 98));
  const timeline = goalWeeks(num(weight, 70), num(targetWeight, 70), goal);
  const estDate = timeline ? goalDate(todayIST(), timeline.weeks) : null;

  const maxHr = 220 - num(age, 25);
  const hrZones = [
    { label: "Recovery", range: "50–60%", bpm: `${Math.round(maxHr * 0.5)}–${Math.round(maxHr * 0.6)} bpm` },
    { label: "Fat burn", range: "60–70%", bpm: `${Math.round(maxHr * 0.6)}–${Math.round(maxHr * 0.7)} bpm` },
    { label: "Cardio", range: "70–80%", bpm: `${Math.round(maxHr * 0.7)}–${Math.round(maxHr * 0.8)} bpm` },
    { label: "Peak", range: "80–90%", bpm: `${Math.round(maxHr * 0.8)}–${Math.round(maxHr * 0.9)} bpm` },
  ];

  return (
    <main className="min-h-dvh bg-[#05070a] px-4 py-10 text-white sm:px-6 lg:px-10">
      <div className="pointer-events-none absolute -top-40 right-0 size-[480px] rounded-full bg-[#0a8cff]/15 blur-[140px]" />

      <div className="relative mx-auto max-w-5xl">
        <Link href="/" className="text-[11px] text-white/40 transition hover:text-white">
          ← THE FREAK GYM
        </Link>

        <h1 className="mt-4 flex items-center gap-3 font-display text-4xl uppercase sm:text-5xl">
          <Calculator className="h-8 w-8 text-[#0a8cff]" />
          Fitness Calculators
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/45">
          Free tools — calorie target, BMI, body-fat, 1RM and goal-date. These are general
          fitness estimates, not medical advice.
        </p>

        {/* Calorie calculator */}
        <section className="mt-8 rounded-2xl border border-white/[0.08] bg-[#0b0f14] p-6">
          <h2 className="font-display text-2xl uppercase">Calorie & macro target</h2>

          <div className="mt-5 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <Label htmlFor="c-sex">Sex</Label>
              <select id="c-sex" value={sex} onChange={(e) => setSex(e.target.value as Sex)} className={SELECT_CLASS}>
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </div>
            <div>
              <Label htmlFor="c-age">Age</Label>
              <Input id="c-age" type="number" value={age} onChange={(e) => setAge(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="c-weight">Weight (kg)</Label>
              <Input id="c-weight" type="number" value={weight} onChange={(e) => setWeight(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="c-height">Height (cm)</Label>
              <Input id="c-height" type="number" value={height} onChange={(e) => setHeight(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="c-activity">Activity</Label>
              <select id="c-activity" value={activity} onChange={(e) => setActivity(e.target.value as ActivityLevel)} className={SELECT_CLASS}>
                {Object.entries(ACTIVITY_FACTORS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {k} (×{v})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="c-goal">Goal</Label>
              <select id="c-goal" value={goal} onChange={(e) => setGoal(e.target.value as Goal)} className={SELECT_CLASS}>
                <option value="fat_loss">Fat loss</option>
                <option value="fat_loss_aggressive">Fat loss (aggressive)</option>
                <option value="maintain">Maintain</option>
                <option value="lean_gain">Lean gain</option>
                <option value="bulk">Bulk</option>
                <option value="recomp">Recomp</option>
                <option value="endurance">Endurance</option>
              </select>
            </div>
            <div>
              <Label htmlFor="c-bodyfat">Body fat % (optional)</Label>
              <Input
                id="c-bodyfat"
                type="number"
                placeholder="e.g. 18"
                value={bodyFat}
                onChange={(e) => setBodyFat(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="c-conditions">Medical flags (optional)</Label>
              <Input
                id="c-conditions"
                placeholder="pregnancy, breastfeeding, diabetes, PCOS, thyroid, hypertension…"
                value={conditions}
                onChange={(e) => setConditions(e.target.value)}
              />
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="BMR"
              value={`${targets.bmr}`}
              sub={`cal/day resting · ${targets.method === "katch_mcardle" ? "Katch-McArdle" : "Mifflin-St Jeor"}`}
            />
            <Stat label="TDEE" value={`${targets.tdee}`} sub="cal/day maintenance" />
            <Stat
              label="Daily target"
              value={`${targets.targetCalories}`}
              sub={`${targets.goalAdjustment > 0 ? "+" : ""}${targets.goalAdjustment} kcal vs TDEE`}
            />
            <Stat label="Protein" value={`${targets.proteinG} g`} sub={`${share(targets.proteinG * 4)}% of calories`} />
            <Stat label="Carbs" value={`${targets.carbsG} g`} sub={`${share(targets.carbsG * 4)}% of calories`} />
            <Stat label="Fat" value={`${targets.fatG} g`} sub={`${share(targets.fatG * 9)}% of calories`} />
            <Stat label="Fibre" value={`${targets.fibreG} g`} sub="per day" />
            <Stat label="Water" value={`${targets.waterL} L`} sub="per day (+ workout)" />
            <Stat label="BMI" value={`${bmiVal}`} sub={bmiCategory(bmiVal)} />
            <Stat label="Ideal weight" value={`${ibw} kg`} sub="Devine formula" />
          </div>

          {targets.warnings.length > 0 && (
            <div className="mt-5 space-y-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">Safety notes</p>
              {targets.warnings.map((w) => (
                <p key={w} className="text-[12px] leading-relaxed text-amber-100/90">
                  • {w}
                </p>
              ))}
            </div>
          )}
          <p className="mt-3 text-[10.5px] leading-relaxed text-white/35">
            Deficit/surplus guide: fat loss −400 to −500 kcal (aggressive −600 to −750, capped at 25% of TDEE), lean gain
            +250 to +350, bulk +400 to +500, maintain/recomp 0. Safety floor: 1200 kcal women / 1500 kcal men. Protein
            target is set per kg of body weight within goal-specific ranges and fat is 20–30% of calories.
          </p>

          <div className="mt-5 flex flex-wrap items-end gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
            <div>
              <Label htmlFor="c-target-weight">Target weight (kg)</Label>
              <Input id="c-target-weight" type="number" value={targetWeight} onChange={(e) => setTargetWeight(e.target.value)} className="w-36" />
            </div>
            <p className="pb-1 text-[12px] text-white/50">
              {timeline && timeline.weeks > 0 ? (
                <>
                  At ~{timeline.weeklyRate} kg/week you&apos;re looking at{" "}
                  <span className="font-semibold text-white">
                    {timeline.weeks} weeks → {formatDateIST(estDate ?? todayIST())}
                  </span>
                </>
              ) : (
                "Set a target weight different from your current weight."
              )}
            </p>
          </div>
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {/* Body fat + HR zones */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0b0f14] p-6">
            <h2 className="font-display text-2xl uppercase">Body-fat (Navy) & HR zones</h2>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <div>
                <Label htmlFor="c-neck">Neck (cm)</Label>
                <Input id="c-neck" type="number" value={neck} onChange={(e) => setNeck(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="c-waist">Waist (cm)</Label>
                <Input id="c-waist" type="number" value={waist} onChange={(e) => setWaist(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="c-hip">Hip (cm)</Label>
                <Input id="c-hip" type="number" value={hip} onChange={(e) => setHip(e.target.value)} />
              </div>
            </div>

            <div className="mt-4">
              <Stat
                label="Estimated body-fat"
                value={bfNavy != null ? `${bfNavy}%` : "—"}
                sub="Navy formula — bring tape measures and enter correct numbers"
              />
            </div>

            <div className="mt-4 space-y-2">
              {hrZones.map((z) => (
                <div key={z.label} className="flex items-center justify-between rounded-lg border border-white/[0.06] px-3 py-2 text-[12px]">
                  <span className="text-white/60">
                    {z.label} <span className="text-white/30">({z.range})</span>
                  </span>
                  <span className="font-semibold text-white tabular-nums">{z.bpm}</span>
                </div>
              ))}
              <p className="text-[10px] text-white/30">Max HR ≈ 220 − age ({maxHr} bpm). Zones are estimates, not commitments.</p>
            </div>
          </section>

          {/* 1RM + MET */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0b0f14] p-6">
            <h2 className="font-display text-2xl uppercase">1RM & calories burned</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="c-lift">Lift weight (kg)</Label>
                <Input id="c-lift" type="number" value={liftWeight} onChange={(e) => setLiftWeight(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="c-reps">Reps</Label>
                <Input id="c-reps" type="number" value={reps} onChange={(e) => setReps(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="c-met">Activity MET</Label>
                <select id="c-met" value={met} onChange={(e) => setMet(e.target.value)} className={SELECT_CLASS}>
                  <option value="3.5">Walking brisk (3.5)</option>
                  <option value="6">Cycling moderate (6)</option>
                  <option value="8">Running 8 km/h (8)</option>
                  <option value="9.8">HIIT circuit (9.8)</option>
                  <option value="5">Weight training (5)</option>
                </select>
              </div>
              <div>
                <Label htmlFor="c-minutes">Minutes</Label>
                <Input id="c-minutes" type="number" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <Stat label="Estimated 1RM" value={`${oneRm(num(liftWeight), num(reps, 1))} kg`} sub="Epley formula" />
              <Stat
                label="Calories burned"
                value={`${caloriesBurned(num(met), num(weight, 70), num(minutes, 60) / 60)} kcal`}
                sub="MET × kg × hours"
              />
            </div>
          </section>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#0a8cff]/30 bg-[#0a8cff]/[0.07] p-6 sm:flex-row">
          <div>
            <p className="font-display text-2xl uppercase">Want your exact diet plan?</p>
            <p className="mt-1 text-[12px] text-white/50">
              Join THE FREAK GYM — our coaches will build your calories, Indian diet and workouts for you.
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild size="lg">
              <Link href="/auth">
                Join now <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <Link href="/#pricing">See plans</Link>
            </Button>
          </div>
        </div>

        <p className={cn("mt-6 text-center text-[10px] text-white/25")}>
          General fitness guidance only — not medical advice. Consult a doctor/coach if you have a health condition.
        </p>
      </div>
    </main>
  );
}
