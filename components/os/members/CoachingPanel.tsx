"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Apple, CheckCircle2, Dumbbell, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { approveDietAction, generateDietForMemberAction } from "@/app/actions/coaching";
import type { CoachingView } from "@/lib/os/coaching";
import { cn } from "@/lib/utils";

function Bar({ pct, label, value }: { pct: number; label: string; value?: string }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="capitalize text-white/55">{label}</span>
        <span className="font-semibold text-white tabular-nums">{value ?? `${pct}%`}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className={cn(
            "h-full rounded-full",
            pct >= 70 ? "bg-[#00e676]" : pct >= 40 ? "bg-amber-400" : "bg-[#ff4d4d]"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function CoachingPanel({
  memberId,
  coaching,
}: {
  memberId: string;
  coaching: CoachingView;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        setNotice(msg);
        router.refresh();
      } else setError(res.error ?? "Failed. Please try again");
    });
  };

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]">{error}</p>
      )}
      {notice && (
        <p className="rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3 py-2 text-[11px] text-[#7dffb8]">{notice}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Diet */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
              <Apple className="h-4 w-4 text-[#00e676]" /> AI Diet (rule-based)
            </h3>
            <span
              className={cn(
                "rounded-md border px-2 py-0.5 text-[10px] font-semibold",
                coaching.draftPlanId
                  ? "border-amber-400/25 bg-amber-400/10 text-amber-300"
                  : "border-white/10 text-white/40"
              )}
            >
              {coaching.draftPlanId ? "Draft ready — approval pending" : "No draft"}
            </span>
          </div>

          {coaching.target ? (
            <p className="mt-2 text-[12px] text-white/50 tabular-nums">
              Target {coaching.target.calories} kcal · {coaching.target.proteinG}g protein · {coaching.target.carbsG}g carbs · {coaching.target.fatG}g fat
            </p>
          ) : (
            <p className="mt-2 text-[12px] text-amber-300">
              Member has not completed onboarding — set a goal in the member app first (2000 kcal default will be used).
            </p>
          )}

          {coaching.approvedMealsToday.length > 0 && (
            <div className="mt-3">
              <p className="text-[11px] font-semibold text-white/50">Today's approved plan:</p>
              <ul className="mt-1.5 space-y-1">
                {coaching.approvedMealsToday.map((m, i) => (
                  <li key={i} className="flex justify-between rounded-lg bg-white/[0.02] px-3 py-1.5 text-[11px]">
                    <span className="text-white/70">
                      <span className="capitalize text-white/35">{m.mealType}</span> · {m.foodName}
                    </span>
                    <span className="text-white/40 tabular-nums">{m.kcal} kcal</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={pending}
              onClick={() => run(() => generateDietForMemberAction(memberId), "Draft diet plan created — preview and approve ✓")}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Generate 7-day diet
            </Button>
            {coaching.draftPlanId && (
              <>
                <Button
                  size="sm"
                  className="bg-[#00e676] text-[#031018] hover:bg-[#33ff9a]"
                  disabled={pending}
                  onClick={() => run(() => approveDietAction({ planId: coaching.draftPlanId!, status: "approved", memberId }), "Diet plan approved — member app me live ✓")}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => run(() => approveDietAction({ planId: coaching.draftPlanId!, status: "rejected", memberId }), "Draft rejected")}
                  className="border-[#ff4d4d]/30 text-[#ff8a8a]"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Workout + recovery */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
          <h3 className="flex items-center gap-2 font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
            <Dumbbell className="h-4 w-4 text-[#0a8cff]" /> Workout & Recovery
          </h3>

          {coaching.todayWorkout ? (
            <div className="mt-3">
              <p className="text-[13px] font-semibold text-white">Today: {coaching.todayWorkout.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-white/40">
                {coaching.todayWorkout.exercises.map((e) => e.name).join(" · ")}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-[12px] text-white/40">Workout could not be generated.</p>
          )}

          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-white/50">Readiness score</span>
              <span className="text-[16px] font-semibold tracking-[-0.02em] tabular-nums">{coaching.readiness != null ? `${coaching.readiness}/100` : "—"}</span>
            </div>
            <Bar pct={coaching.readiness ?? 0} label="Overall readiness" />
            {coaching.recovery.map((r) => (
              <Bar key={r.muscle} label={r.muscle} pct={r.recoveredPct} />
            ))}
          </div>

          {coaching.recentPrs.length > 0 && (
            <p className="mt-3 text-[11px] text-[#7dffb8]">
              Recent PRs: {coaching.recentPrs.join(", ")}
            </p>
          )}

          {coaching.metrics.length > 0 && (
            <p className="mt-2 text-[11px] text-white/40 tabular-nums">
              Weight: {coaching.metrics.map((m) => m.weightKg).filter(Boolean).join(" → ")} kg
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
