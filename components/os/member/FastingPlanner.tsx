"use client";

import { useState, useTransition } from "react";
import { CalendarHeart, Check, Info, Loader2 } from "lucide-react";
import { setFastingModeAction } from "@/app/actions/wellness";
import { FASTING_MODES, getFastingPlan } from "@/lib/os/fasting";
import { cn } from "@/lib/utils";

export default function FastingPlanner({
  initialMode,
  currentCalories,
}: {
  initialMode: string | null;
  currentCalories: number | null;
}) {
  const [mode, setMode] = useState<string>(initialMode ?? "none");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const choose = (next: string) => {
    const prev = mode;
    setMode(next);
    setSaved(false);
    setError(null);
    startTransition(async () => {
      const res = await setFastingModeAction(next);
      if (res.ok) setSaved(true);
      else {
        setMode(prev);
        setError(res.error ?? "Could not save fasting plan");
      }
    });
  };

  const plan = getFastingPlan(mode);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex items-center gap-2">
          <CalendarHeart className="h-4 w-4 text-os-accent" />
          <h2 className="text-[13px] font-semibold text-os-text">Festival and fasting planner</h2>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-os-muted">
          Pick the fast you are observing. Your daily calorie and protein targets, gym-synced diet and AI Coach adjust automatically, and
          you get a simple meal plan with safe portions.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => choose("none")}
            className={cn(
              "rounded-xl border px-3 py-2 text-[12px] font-semibold transition",
              mode === "none" ? "border-os-accent bg-os-accent/10 text-os-accent" : "border-os-line bg-os-raised text-os-secondary hover:border-os-accent/40"
            )}
          >
            No fasting
          </button>
          {FASTING_MODES.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => choose(p.id)}
              className={cn(
                "rounded-xl border px-3 py-2 text-left text-[12px] font-semibold transition",
                mode === p.id ? "border-os-accent bg-os-accent/10 text-os-accent" : "border-os-line bg-os-raised text-os-secondary hover:border-os-accent/40"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2 text-[11px]">
          {pending && <Loader2 className="h-3 w-3 animate-spin text-os-muted" />}
          {saved && !pending && (
            <span className="inline-flex items-center gap-1 text-os-success">
              <Check className="h-3 w-3" /> Fasting plan saved. Targets updated.
            </span>
          )}
          {error && <span className="text-os-danger">{error}</span>}
        </div>
      </section>

      {plan ? (
        <>
          <section className="rounded-2xl border border-os-accent/30 bg-os-accent/5 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-os-accent">{plan.duration}</p>
            <h3 className="mt-0.5 text-[18px] font-semibold text-os-text">{plan.label}</h3>
            <p className="text-[11.5px] text-os-muted">{plan.subtitle}</p>

            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <div className="rounded-xl border border-os-line bg-os-surface p-3">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-os-muted">Eating window</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-os-secondary">{plan.eatingWindow}</p>
              </div>
              <div className="rounded-xl border border-os-line bg-os-surface p-3">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-os-muted">Calories and protein</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-os-secondary">{plan.kcalGuidance}</p>
              </div>
              <div className="rounded-xl border border-os-line bg-os-surface p-3">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-os-muted">Hydration</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-os-secondary">{plan.hydration}</p>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-os-line bg-os-surface p-3">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-os-muted">Breaking the fast</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-os-secondary">{plan.breakingFast}</p>
            </div>
          </section>

          <section className="rounded-2xl border border-os-line bg-os-surface p-4">
            <h3 className="text-[13px] font-semibold text-os-text">Sample fasting-day meals</h3>
            <ul className="mt-2 divide-y divide-os-line/70">
              {plan.mealIdeas.map((m) => (
                <li key={m.meal} className="flex items-start justify-between gap-3 py-2">
                  <div>
                    <p className="text-[11.5px] font-semibold text-os-text">{m.meal}</p>
                    <p className="text-[11px] leading-relaxed text-os-secondary">{m.idea}</p>
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-os-muted">about {m.kcal} kcal</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10.5px] text-os-muted">
              {currentCalories ? `Your normal target is ${currentCalories} kcal/day and is adjusted above for ${plan.label}. ` : ""}
              Portions are a guide; the protein target matters most on fasting days.
            </p>
          </section>

          <div className="grid gap-3 sm:grid-cols-3">
            <section className="rounded-2xl border border-os-success/30 bg-os-success/5 p-4">
              <h3 className="text-[12px] font-semibold text-os-success">Eat freely</h3>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-os-secondary">
                {plan.allowed.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
            <section className="rounded-2xl border border-os-danger/30 bg-os-danger/5 p-4">
              <h3 className="text-[12px] font-semibold text-os-danger">Avoid</h3>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-os-secondary">
                {plan.avoid.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
            <section className="rounded-2xl border border-os-line bg-os-surface p-4">
              <h3 className="text-[12px] font-semibold text-os-text">Rules that matter</h3>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-os-secondary">
                {plan.rules.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
          </div>

          <div className="flex items-start gap-2 rounded-2xl border border-os-warning/30 bg-os-warning/10 p-4">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-os-warning" />
            <p className="text-[11.5px] leading-relaxed text-os-secondary">{plan.medicalNote}</p>
          </div>
        </>
      ) : (
        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <p className="text-[11.5px] leading-relaxed text-os-muted">
            No fasting plan is active. Choose Navratri, Ekadashi, Ramzan or Karva Chauth above when you observe a fast, and your calorie
            and protein targets will adjust with a safe floor of 1200 kcal. Select &quot;No fasting&quot; after the festival ends.
          </p>
        </section>
      )}
    </div>
  );
}
