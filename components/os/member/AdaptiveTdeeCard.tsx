"use client";

import { useState, useTransition } from "react";
import { Activity, Loader2, Sparkles } from "lucide-react";
import { applyAdaptiveTargetAction } from "@/app/actions/coaching";
import { cn } from "@/lib/utils";

type Result = {
  status: "ok" | "insufficient";
  maintenanceKcal: number | null;
  avgIntake: number | null;
  weightDeltaKg: number | null;
  spanDays: number;
  loggedDays: number;
  confidence: "low" | "medium" | "high";
  recommendedKcal: number | null;
  floorKcal: number;
  goalAdjustment: number;
  reason: string;
};

const CONF: Record<string, string> = {
  high: "border-os-success/30 bg-os-success/10 text-os-success",
  medium: "border-os-warning/30 bg-os-warning/10 text-os-warning",
  low: "border-os-line bg-os-raised text-os-muted",
};

export default function AdaptiveTdeeCard({
  result,
  currentTarget,
}: {
  result: Result;
  currentTarget: number | null;
}) {
  const [applied, setApplied] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const canApply =
    result.status === "ok" &&
    result.recommendedKcal != null &&
    result.recommendedKcal !== currentTarget;

  const apply = () => {
    setError(null);
    startTransition(async () => {
      const res = await applyAdaptiveTargetAction();
      if (res.ok && res.calories) setApplied(res.calories);
      else setError(res.error ?? "Apply failed");
    });
  };

  return (
    <section className="rounded-2xl border border-os-line bg-os-surface p-4">
      <div className="flex items-center gap-2">
        <Activity className="h-4 w-4 text-os-accent" />
        <h2 className="text-[13px] font-semibold text-os-text">Adaptive TDEE</h2>
        <span
          className={cn(
            "ml-auto rounded-full border px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider",
            CONF[result.confidence]
          )}
        >
          {result.confidence} confidence
        </span>
      </div>

      {result.status !== "ok" ? (
        <p className="mt-2 text-[11.5px] text-os-muted">{result.reason}</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-os-line bg-os-raised/50 p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Maintenance</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-text">
                {result.maintenanceKcal}
              </p>
            </div>
            <div className="rounded-xl border border-os-line bg-os-raised/50 p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Avg intake</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-text">
                {result.avgIntake}
              </p>
            </div>
            <div className="rounded-xl border border-os-line bg-os-raised/50 p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Weight Δ</p>
              <p
                className={cn(
                  "text-[16px] font-semibold tabular-nums",
                  (result.weightDeltaKg ?? 0) < 0
                    ? "text-os-success"
                    : (result.weightDeltaKg ?? 0) > 0
                      ? "text-os-warning"
                      : "text-os-text"
                )}
              >
                {(result.weightDeltaKg ?? 0) > 0 ? "+" : ""}
                {result.weightDeltaKg} kg
              </p>
            </div>
            <div className="rounded-xl border border-os-accent/30 bg-os-accent/10 p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Suggested</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-accent">
                {result.recommendedKcal}
              </p>
            </div>
          </div>

          <p className="mt-2 text-[10.5px] text-os-muted">
            {result.loggedDays} food-log days · {result.spanDays} day weight span · floor {result.floorKcal} kcal.
            {result.goalAdjustment !== 0
              ? ` Goal adjustment ${result.goalAdjustment > 0 ? "+" : ""}${result.goalAdjustment} kcal.`
              : ""}
          </p>

          <div className="mt-2 flex items-center gap-3">
            {canApply ? (
              <button
                type="button"
                onClick={apply}
                disabled={pending}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-os-accent px-3 text-[11px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
              >
                {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                Apply {result.recommendedKcal} kcal
              </button>
            ) : (
              <span className="text-[11px] text-os-muted">
                {currentTarget ? `Current target ${currentTarget} kcal — already optimal.` : "Apply karne ke liye onboarding complete karo."}
              </span>
            )}
            {applied != null && (
              <span className="text-[11px] text-os-success">Target {applied} kcal ✓</span>
            )}
            {error && <span className="text-[11px] text-os-danger">{error}</span>}
          </div>
        </>
      )}
    </section>
  );
}
