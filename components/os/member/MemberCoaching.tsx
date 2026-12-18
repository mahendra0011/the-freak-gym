"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Apple, Dumbbell, Ruler, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adaptiveTdeeAction,
  deleteFoodLogAction,
  logFoodAction,
  logSetAction,
  recordMetricAction,
  saveOnboardingAction,
  updateMemberPrefsAction,
} from "@/app/actions/coaching";
import type { CoachingView } from "@/lib/os/coaching";
import { cn } from "@/lib/utils";

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

function Bar({ pct, label }: { pct: number; label: string }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="capitalize text-white/55">{label}</span>
        <span className="font-semibold text-white tabular-nums">{pct}%</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className={cn("h-full rounded-full", pct >= 70 ? "bg-[#00e676]" : pct >= 40 ? "bg-amber-400" : "bg-[#ff4d4d]")}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function MemberCoaching({
  coaching,
  sexDefault = "male",
  ageDefault = 25,
  prefs,
}: {
  coaching: CoachingView;
  sexDefault?: "male" | "female";
  ageDefault?: number;
  prefs?: { weightUnit: string; language: string };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [goal, setGoal] = useState("fat_loss");
  const [weight, setWeight] = useState(coaching.goal?.weightKg ? String(coaching.goal.weightKg) : "70");
  const [height, setHeight] = useState(coaching.goal?.heightCm ? String(coaching.goal.heightCm) : "170");
  const [targetW, setTargetW] = useState("");
  const [activity, setActivity] = useState(coaching.goal?.activityLevel ?? "moderate");
  const [dietType, setDietType] = useState(coaching.goal?.dietType ?? "veg");
  const [days, setDays] = useState(String(coaching.goal?.daysPerWeek ?? 4));
  const [equipment, setEquipment] = useState(coaching.goal?.equipment ?? "gym");
  const [conditions, setConditions] = useState(coaching.goal?.conditions ?? "");
  const [allergies, setAllergies] = useState(coaching.goal?.allergies ?? "");

  const [foodLabel, setFoodLabel] = useState("");
  const [foodQty, setFoodQty] = useState("1");
  const [foodSource, setFoodSource] = useState<"search" | "voice" | "photo" | "text" | "barcode">("search");

  const [exName, setExName] = useState("");
  const [exWeight, setExWeight] = useState("20");
  const [exReps, setExReps] = useState("10");
  const [exRpe, setExRpe] = useState("8");

  const [mWeight, setMWeight] = useState("");
  const [mWaist, setMWaist] = useState("");
  const [weightUnit, setWeightUnit] = useState(prefs?.weightUnit ?? "kg");
  const [language, setLanguage] = useState(prefs?.language ?? "en");

  const run = (fn: () => Promise<{ ok: boolean; error?: string; isPr?: boolean }>, msg: string) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        setNotice(res.isPr ? `new PR! ${msg}` : msg);
        router.refresh();
      } else setError(res.error ?? "Failed. Please try again");
    });
  };

  const target = coaching.target;
  const kcalPct = target ? Math.min(100, Math.round((coaching.todayKcal / Math.max(1, target.calories)) * 100)) : 0;

  return (
    <div className="mt-6 space-y-4">
      {error && (
        <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs text-[#ff8a8a]">{error}</p>
      )}
      {notice && (
        <p className="rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3.5 py-2.5 text-xs text-[#7dffb8]">{notice}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Diet today */}
        <div className="rounded-2xl border border-white/10 bg-[#0b0f14] p-6">
          <div className="flex items-center gap-2">
            <Apple className="h-4 w-4 text-[#00e676]" />
            <h2 className="font-accent text-[11px] font-bold tracking-[0.2em] text-white/70 uppercase">Today's food</h2>
          </div>

          {target ? (
            <div className="mt-4 flex items-center gap-4">
              <div
                className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(#00e676 ${kcalPct * 3.6}deg, rgba(255,255,255,0.08) 0deg)`,
                }}
              >
                <div className="flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full bg-[#0b0f14]">
                  <span className="text-[15px] font-semibold tracking-[-0.01em] leading-none tabular-nums">{coaching.todayKcal}</span>
                  <span className="text-[9px] text-white/35">/ {target.calories} kcal</span>
                </div>
              </div>
              <div className="text-[11px] leading-relaxed text-white/50">
                <p>Protein: <span className="font-semibold text-white tabular-nums">{Math.round(coaching.todayProtein)}g</span> / {target.proteinG}g</p>
                <p>Target: {target.calories} kcal · {target.carbsG}g carbs · {target.fatG}g fat</p>
                <p>Water: {String(target.waterL)} L/day</p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-[12px] leading-relaxed text-white/45">
              Calories are not set yet — complete onboarding below and targets will be created automatically.
            </p>
          )}

          {coaching.approvedMealsToday.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold text-white/50">Coach's diet plan for today:</p>
              <ul className="mt-1.5 space-y-1">
                {coaching.approvedMealsToday.map((m, i) => (
                  <li key={i} className="flex justify-between rounded-lg bg-white/[0.02] px-3 py-1.5 text-[11px]">
                    <span className="text-white/70"><span className="capitalize text-white/35">{m.mealType}</span> · {m.foodName}</span>
                    <span className="text-white/40 tabular-nums">{m.kcal} kcal</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {coaching.todayMeals.length > 0 && (
            <ul className="mt-3 space-y-1">
              {coaching.todayMeals.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-white/55">{m.label}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-white/40 tabular-nums">{m.kcal} kcal</span>
                    <button
                      type="button"
                      aria-label={`Remove ${m.label}`}
                      title="Remove this entry"
                      disabled={pending}
                      onClick={() => run(() => deleteFoodLogAction(m.id), "Entry removed ✓")}
                      className="rounded-md border border-os-line p-1 text-white/35 transition hover:border-[#ff4d4d]/40 hover:text-[#ff8a8a] disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 grid grid-cols-[1fr_64px_auto] gap-2">
            <Input value={foodLabel} onChange={(e) => setFoodLabel(e.target.value)} placeholder="2 roti, 1 katori dal…" />
            <Input type="number" min={0.25} step={0.25} value={foodQty} onChange={(e) => setFoodQty(e.target.value)} aria-label="Quantity" />
            <Button
              disabled={pending || foodLabel.trim().length < 2}
              onClick={() => run(() => logFoodAction({ label: foodLabel, qty: Number(foodQty), source: foodSource }), "Food logged ✓")}
            >
              Log
            </Button>
          </div>
          <div className="mt-2 flex gap-2">
            <select value={foodSource} onChange={(e) => setFoodSource(e.target.value as typeof foodSource)} className={SELECT_CLASS} aria-label="Log source">
              <option value="search">Search</option>
              <option value="text">Text description</option>
              <option value="voice">Voice</option>
              <option value="photo">Photo (AI estimate)</option>
              <option value="barcode">Barcode</option>
            </select>
          </div>
          <p className="mt-2 text-[10px] text-white/30">AI estimates carry an &quot;estimate&quot; label — enter the correct quantity if wrong; the system learns from feedback.</p>
          <button
            type="button"
            onClick={() => copyLastMeal()}
            className="mt-1 text-[10px] text-white/35 underline underline-offset-2 hover:text-white/60"
          >
            Copy last logged meal
          </button>
        </div>

        {/* Workout today + recovery */}
        <div className="rounded-2xl border border-white/10 bg-[#0b0f14] p-6">
          <div className="flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-[#0a8cff]" />
            <h2 className="font-accent text-[11px] font-bold tracking-[0.2em] text-white/70 uppercase">Workout & Recovery</h2>
          </div>

          {coaching.todayWorkout && (
            <div className="mt-3">
              <p className="text-[13px] font-semibold text-white">Today: {coaching.todayWorkout.title}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {coaching.todayWorkout.exercises.map((e) => (
                  <button
                    key={e.name}
                    type="button"
                    onClick={() => setExName(e.name)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[10px] transition",
                      exName === e.name
                        ? "border-[#0a8cff]/50 bg-[#0a8cff]/15 text-white"
                        : "border-white/10 text-white/50 hover:text-white"
                    )}
                  >
                    {e.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="wk-ex">Exercise</Label>
              <Input id="wk-ex" value={exName} onChange={(e) => setExName(e.target.value)} placeholder="Bench Press" />
            </div>
            <div>
              <Label htmlFor="wk-rpe">RPE (1-10)</Label>
              <Input id="wk-rpe" type="number" min={1} max={10} value={exRpe} onChange={(e) => setExRpe(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="wk-w">Weight (kg)</Label>
              <Input id="wk-w" type="number" min={0} value={exWeight} onChange={(e) => setExWeight(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="wk-reps">Reps</Label>
              <Input id="wk-reps" type="number" min={1} value={exReps} onChange={(e) => setExReps(e.target.value)} />
            </div>
          </div>
          <Button
            className="mt-3 w-full"
            disabled={pending || exName.trim().length < 2}
            onClick={() => {
              setError(null);
              setNotice(null);
              startTransition(async () => {
                const res = await logSetAction({
                  exerciseName: exName,
                  weightKg: Number(exWeight),
                  reps: Number(exReps),
                  rpe: Number(exRpe),
                });
                if (res.ok) {
                  setNotice(res.suggestion ?? "Set logged ✓");
                  router.refresh();
                } else setError(res.error ?? "Set could not be logged");
              });
            }}
          >
            Log set
          </Button>

          <div className="mt-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-white/50">Readiness</span>
              <span className="text-[16px] font-semibold tracking-[-0.02em] tabular-nums">{coaching.readiness != null ? `${coaching.readiness}/100` : "—"}</span>
            </div>
            <div className="mt-2 space-y-2">
              {coaching.recovery.map((r) => (
                <Bar key={r.muscle} label={r.muscle} pct={r.recoveredPct} />
              ))}
            </div>
            {coaching.recentPrs.length > 0 && (
              <p className="mt-3 text-[11px] text-[#7dffb8]">Recent PRs: {coaching.recentPrs.join(", ")}</p>
            )}
          </div>
        </div>

        {/* Onboarding + metrics */}
        <div className="rounded-2xl border border-white/10 bg-[#0b0f14] p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <h2 className="font-accent text-[11px] font-bold tracking-[0.2em] text-white/70 uppercase">
              {coaching.goal ? "Update my goal" : "Onboarding — plan in 30 sec"}
            </h2>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ob-goal">Goal</Label>
              <select id="ob-goal" value={goal} onChange={(e) => setGoal(e.target.value)} className={SELECT_CLASS}>
                <option value="fat_loss">Fat loss</option>
                <option value="maintain">Maintain</option>
                <option value="lean_gain">Lean gain</option>
                <option value="bulk">Muscle gain / Bulk</option>
                <option value="recomp">Recomp</option>
              </select>
            </div>
            <div>
              <Label htmlFor="ob-days">Days / week</Label>
              <select id="ob-days" value={days} onChange={(e) => setDays(e.target.value)} className={SELECT_CLASS}>
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n} days</option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="ob-weight">Weight (kg)</Label>
              <Input id="ob-weight" type="number" value={weight} onChange={(e) => setWeight(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ob-height">Height (cm)</Label>
              <Input id="ob-height" type="number" value={height} onChange={(e) => setHeight(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ob-target">Target weight</Label>
              <Input id="ob-target" type="number" value={targetW} onChange={(e) => setTargetW(e.target.value)} placeholder="optional" />
            </div>
            <div>
              <Label htmlFor="ob-activity">Activity</Label>
              <select id="ob-activity" value={activity} onChange={(e) => setActivity(e.target.value)} className={SELECT_CLASS}>
                <option value="sedentary">Sedentary</option>
                <option value="light">Light 1-3 days</option>
                <option value="moderate">Moderate 3-5 days/week</option>
                <option value="very">Very active 6-7 days</option>
                <option value="extra">Extra active</option>
              </select>
            </div>
            <div>
              <Label htmlFor="ob-diet">Food preference</Label>
              <select id="ob-diet" value={dietType} onChange={(e) => setDietType(e.target.value)} className={SELECT_CLASS}>
                <option value="veg">Veg</option>
                <option value="egg">Eggetarian</option>
                <option value="nonveg">Non-veg</option>
                <option value="vegan">Vegan</option>
                <option value="jain">Jain</option>
              </select>
            </div>
            <div>
              <Label htmlFor="ob-equip">Equipment</Label>
              <select id="ob-equip" value={equipment} onChange={(e) => setEquipment(e.target.value)} className={SELECT_CLASS}>
                <option value="gym">Full gym</option>
                <option value="dumbbell">Dumbbell only</option>
                <option value="bodyweight">Home / bodyweight</option>
              </select>
            </div>
            <div>
              <Label htmlFor="ob-allergy">Allergies</Label>
              <Input id="ob-allergy" value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="Peanuts…" />
            </div>
            <div>
              <Label htmlFor="ob-cond">Conditions</Label>
              <Input id="ob-cond" value={conditions} onChange={(e) => setConditions(e.target.value)} placeholder="Thyroid, PCOS…" />
            </div>
          </div>

          <Button
            className="mt-4 w-full"
            disabled={pending}
            onClick={() =>
              run(
                () =>
                  saveOnboardingAction({
                    goal: goal as never,
                    sex: sexDefault,
                    age: ageDefault,
                    heightCm: Number(height),
                    weightKg: Number(weight),
                    targetWeightKg: targetW ? Number(targetW) : undefined,
                    activity: activity as never,
                    dietType,
                    allergies: allergies || undefined,
                    conditions: conditions || undefined,
                    daysPerWeek: Number(days),
                    equipment,
                    experience: "beginner",
                  }),
                "Goal saved — calories auto-calculated ✓ Your diet plan arrives after coach approval."
              )
            }
          >
            Save goal & calories
          </Button>

          <div className="mt-5 border-t border-white/[0.07] pt-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-white/50">
              <Ruler className="h-3.5 w-3.5 text-[#0a8cff]" /> Today's measurement
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Input type="number" step="0.1" value={mWeight} onChange={(e) => setMWeight(e.target.value)} placeholder="Weight kg" />
              <Input type="number" step="0.1" value={mWaist} onChange={(e) => setMWaist(e.target.value)} placeholder="Waist cm" />
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2 w-full"
              disabled={pending || (!mWeight && !mWaist)}
              onClick={() =>
                run(
                  () =>
                    recordMetricAction({
                      weightKg: mWeight ? Number(mWeight) : undefined,
                      waistCm: mWaist ? Number(mWaist) : undefined,
                    }),
                  "Measurement save ✓"
                )
              }
            >
              Save measurement
            </Button>
            {coaching.metrics.length > 0 && (
              <p className="mt-2 text-[10px] text-white/35 tabular-nums">
                Weight trend: {coaching.metrics.map((m) => m.weightKg).filter(Boolean).join(" → ")} kg
              </p>
            )}
          </div>

          <div className="mt-5 border-t border-white/[0.07] pt-4">
            <p className="text-[11px] font-semibold text-white/50">Weekly calorie adjust (adaptive TDEE)</p>
            <p className="mt-1 text-[10px] leading-relaxed text-white/35">
              Targets auto-adjust from the last 14 days of logged food + weight trend (max ±150/week). Log on 60%+ of days.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2 w-full"
              disabled={pending || !target}
              onClick={() =>
                run(async () => {
                  const res = await adaptiveTdeeAction();
                  if (res.ok && res.suggestion) setNotice(res.suggestion);
                  return res;
                }, "Calories checked ✓")
              }
            >
              Adjust my calories
            </Button>
          </div>

          <div className="mt-5 border-t border-white/[0.07] pt-4">
            <p className="text-[11px] font-semibold text-white/50">Preferences</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor="pref-unit">Weight unit</Label>
                <select id="pref-unit" value={weightUnit} onChange={(e) => setWeightUnit(e.target.value)} className={SELECT_CLASS}>
                  <option value="kg">Kilograms (kg)</option>
                  <option value="lbs">Pounds (lbs)</option>
                </select>
              </div>
              <div>
                <Label htmlFor="pref-lang">Language</Label>
                <select id="pref-lang" value={language} onChange={(e) => setLanguage(e.target.value)} className={SELECT_CLASS}>
                  <option value="en">English</option>
                  <option value="hi">हिंदी (Hindi)</option>
                  <option value="mr">मराठी (Marathi)</option>
                  <option value="gu">ગુજરાતી (Gujarati)</option>
                  <option value="ta">தமிழ் (Tamil)</option>
                  <option value="te">తెలుగు (Telugu)</option>
                  <option value="bn">বাংলা (Bengali)</option>
                  <option value="pa">ਪੰਜਾਬੀ (Punjabi)</option>
                </select>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2 w-full"
              disabled={pending}
              onClick={() =>
                run(
                  () => updateMemberPrefsAction({ weightUnit: weightUnit as "kg" | "lbs", language }), "Preferences saved"
                )
              }
            >
              Save preferences
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  function copyLastMeal() {
    const last = coaching.todayMeals[coaching.todayMeals.length - 1];
    if (last) setFoodLabel(last.label);
  }
}
