"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { saveOnboardingAction } from "@/app/actions/coaching";

const STEPS = ["Body", "Goal & Diet", "Health & Budget", "Training"] as const;

type Values = {
  goal: "fat_loss" | "fat_loss_aggressive" | "maintain" | "lean_gain" | "bulk" | "recomp" | "endurance";
  sex: "male" | "female";
  age: string;
  heightCm: string;
  weightKg: string;
  targetWeightKg: string;
  bodyFatPct: string;
  activity: "sedentary" | "light" | "moderate" | "very" | "extra";
  dietType: "veg" | "nonveg" | "egg" | "jain" | "vegan";
  allergies: string;
  conditions: string;
  injuries: string;
  budget: string;
  daysPerWeek: string;
  equipment: "gym" | "home" | "dumbbell" | "bodyweight";
  experience: "beginner" | "intermediate" | "advanced";
};

const input =
  "h-10 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50";
const label = "mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-os-muted";

export default function OnboardingForm({
  name,
  initial,
}: {
  name: string;
  initial?: Partial<Values>;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Values>({
    goal: "fat_loss",
    sex: "male",
    age: "25",
    heightCm: "175",
    weightKg: "72",
    targetWeightKg: "",
    bodyFatPct: "",
    activity: "moderate",
    dietType: "veg",
    allergies: "",
    conditions: "",
    injuries: "",
    budget: "",
    daysPerWeek: "4",
    equipment: "gym",
    experience: "beginner",
    ...initial,
  });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const res = await saveOnboardingAction({
        goal: values.goal,
        sex: values.sex,
        age: Number(values.age),
        heightCm: Number(values.heightCm),
        weightKg: Number(values.weightKg),
        targetWeightKg: values.targetWeightKg ? Number(values.targetWeightKg) : undefined,
        bodyFatPct: values.bodyFatPct ? Number(values.bodyFatPct) : undefined,
        activity: values.activity,
        dietType: values.dietType,
        allergies: values.allergies.trim() || undefined,
        conditions: values.conditions.trim() || undefined,
        injuries: values.injuries.trim() || undefined,
        budget: values.budget ? Number(values.budget) : undefined,
        daysPerWeek: Number(values.daysPerWeek),
        equipment: values.equipment,
        experience: values.experience,
      });
      if (res.ok) {
        setDone(true);
        router.refresh();
      } else {
        setError(res.error ?? "Save failed");
      }
    });
  };

  if (done) {
    return (
      <div className="rounded-2xl border border-os-success/30 bg-os-surface p-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-os-success" />
        <h2 className="mt-3 text-xl font-semibold text-os-text">Profile saved</h2>
        <p className="mt-1 text-[12px] text-os-muted">
          Calorie/macro targets are calculated. Your diet and workout pages are live now.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <a href="/member/diet" className="os-btn os-btn-primary os-btn-sm">Open diet plan</a>
          <a href="/member/workout" className="os-btn os-btn-secondary os-btn-sm">Open workout</a>
          <a href="/member/progress" className="os-btn os-btn-ghost os-btn-sm">Track progress</a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => (
          <div
            key={s}
            className={`rounded-xl border p-2.5 text-center text-[10.5px] font-semibold ${
              i === step
                ? "border-os-accent bg-os-accent-soft text-os-accent"
                : i < step
                  ? "border-os-success/40 bg-os-success-soft text-os-success"
                  : "border-os-line bg-os-surface text-os-muted"
            }`}
          >
            {i + 1}. {s}
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-2xl border border-os-line bg-os-surface p-5">
        <p className="text-[13px] font-semibold text-os-text">{name}</p>

        {step === 0 && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <label><span className={label}>Sex</span>
                <select className={input} value={values.sex} onChange={(e) => set("sex", e.target.value as Values["sex"])}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </label>
              <label><span className={label}>Age</span>
                <input className={input} inputMode="numeric" value={values.age} onChange={(e) => set("age", e.target.value)} />
              </label>
              <label><span className={label}>Activity</span>
                <select className={input} value={values.activity} onChange={(e) => set("activity", e.target.value as Values["activity"])}>
                  <option value="sedentary">Sedentary (desk job)</option>
                  <option value="light">Light (1-2 days)</option>
                  <option value="moderate">Moderate (3-4 days)</option>
                  <option value="very">Very active (5-6 days)</option>
                  <option value="extra">Athlete</option>
                </select>
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label><span className={label}>Height (cm)</span>
                <input className={input} inputMode="decimal" value={values.heightCm} onChange={(e) => set("heightCm", e.target.value)} />
              </label>
              <label><span className={label}>Weight (kg)</span>
                <input className={input} inputMode="decimal" value={values.weightKg} onChange={(e) => set("weightKg", e.target.value)} />
              </label>
              <label><span className={label}>Target weight (optional)</span>
                <input className={input} inputMode="decimal" placeholder="65" value={values.targetWeightKg} onChange={(e) => set("targetWeightKg", e.target.value)} />
              </label>
              <label><span className={label}>Body fat % (optional)</span>
                <input className={input} inputMode="decimal" placeholder="18" value={values.bodyFatPct} onChange={(e) => set("bodyFatPct", e.target.value)} />
              </label>
            </div>
            <p className="text-[10.5px] text-os-muted">
              Body fat is optional — when provided we use Katch-McArdle (lean body mass) for BMR instead of Mifflin-St Jeor.
            </p>
          </>
        )}

        {step === 1 && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className={label}>Goal</span>
              <select className={input} value={values.goal} onChange={(e) => set("goal", e.target.value as Values["goal"])}>
                <option value="fat_loss">Fat loss (steady)</option>
                <option value="fat_loss_aggressive">Fat loss (aggressive)</option>
                <option value="maintain">Maintain</option>
                <option value="lean_gain">Lean gain</option>
                <option value="bulk">Bulk</option>
                <option value="recomp">Recomp</option>
                <option value="endurance">Endurance</option>
              </select>
            </label>
            <label><span className={label}>Diet type</span>
              <select className={input} value={values.dietType} onChange={(e) => set("dietType", e.target.value as Values["dietType"])}>
                <option value="veg">Vegetarian</option>
                <option value="nonveg">Non-veg</option>
                <option value="egg">Eggitarian</option>
                <option value="jain">Jain</option>
                <option value="vegan">Vegan</option>
              </select>
            </label>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <label><span className={label}>Allergies (hard block)</span>
              <input className={input} placeholder="peanut, lactose, gluten…" value={values.allergies} onChange={(e) => set("allergies", e.target.value)} />
            </label>
            <label><span className={label}>Medical conditions</span>
              <input className={input} placeholder="diabetes, PCOS, thyroid, hypertension…" value={values.conditions} onChange={(e) => set("conditions", e.target.value)} />
            </label>
            <label><span className={label}>Injuries / pain areas (used as training caution)</span>
              <input className={input} placeholder="knee pain, lower back, shoulder injury…" value={values.injuries} onChange={(e) => set("injuries", e.target.value)} />
            </label>
            <label><span className={label}>Daily food budget (₹, optional)</span>
              <input className={input} inputMode="numeric" placeholder="300" value={values.budget} onChange={(e) => set("budget", e.target.value)} />
            </label>
            <p className="rounded-xl border border-os-warning/30 bg-os-warning-soft px-3 py-2 text-[11px] text-os-warning">
              If you have a medical condition, get doctor clearance first. The diet generator blocks on these flags.
            </p>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-3 sm:grid-cols-3">
            <label><span className={label}>Days / week</span>
              <select className={input} value={values.daysPerWeek} onChange={(e) => set("daysPerWeek", e.target.value)}>
                {[2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{d} days</option>)}
              </select>
            </label>
            <label><span className={label}>Equipment</span>
              <select className={input} value={values.equipment} onChange={(e) => set("equipment", e.target.value as Values["equipment"])}>
                <option value="gym">Full gym</option>
                <option value="home">Home</option>
                <option value="dumbbell">Dumbbells only</option>
                <option value="bodyweight">Bodyweight</option>
              </select>
            </label>
            <label><span className={label}>Experience</span>
              <select className={input} value={values.experience} onChange={(e) => set("experience", e.target.value as Values["experience"])}>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
          </div>
        )}

        {error && <p className="text-[11.5px] text-os-danger">{error}</p>}

        <div className="flex items-center justify-between border-t border-os-line pt-3">
          <button
            type="button"
            disabled={step === 0 || pending}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-os-line px-3 text-[11.5px] font-semibold text-os-text disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(3, s + 1))}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[11.5px] font-semibold text-white"
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={pending}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-success px-4 text-[11.5px] font-semibold text-[#031018] disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save profile"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
