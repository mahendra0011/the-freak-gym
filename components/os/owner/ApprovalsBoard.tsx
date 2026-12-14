"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Salad, X } from "lucide-react";
import { approveDietAction } from "@/app/actions/coaching";
import type { DietPlanRow } from "@/lib/os/coaching";

export default function ApprovalsBoard({ plans }: { plans: DietPlanRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const visible = plans.filter((p) => !hidden.has(p.id));

  const act = (plan: DietPlanRow, status: "approved" | "rejected") => {
    setError(null);
    setBusyId(plan.id);
    startTransition(async () => {
      const res = await approveDietAction({
        planId: plan.id,
        status,
        memberId: plan.memberId,
      });
      setBusyId(null);
      if (res.ok) {
        setHidden((prev) => new Set(prev).add(plan.id));
        router.refresh();
      } else {
        setError(res.error ?? "Plan could not be updated. Try again.");
      }
    });
  };

  if (visible.length === 0) {
    return (
      <div className="rounded-2xl border border-os-line bg-os-surface p-10 text-center">
        <p className="text-sm font-medium text-os-text">All caught up 🎉</p>
        <p className="mt-1 text-xs text-os-muted">0 pending approvals.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-xl border border-os-danger/30 bg-os-danger/10 px-3 py-2 text-xs text-os-danger">
          {error}
        </p>
      )}
      {visible.map((plan) => {
        const busy = busyId === plan.id && pending;
        return (
          <div
            key={plan.id}
            className="flex flex-col justify-between gap-4 rounded-2xl border border-os-line bg-os-surface p-4 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-os-accent-soft text-os-accent">
                <Salad className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-os-text">
                  <span>{plan.memberName}</span>
                  <span className="rounded-full bg-os-raised px-2 py-0.5 text-[10px] font-semibold text-os-muted">
                    Diet Plan
                  </span>
                  <span className="font-mono text-[10px] text-os-muted">{plan.memberCode}</span>
                </div>
                <p className="mt-0.5 text-xs text-os-muted">
                  {plan.kcal} kcal/day · {plan.meals} meals · week {plan.weekStart}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => act(plan, "approved")}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-success px-3.5 text-xs font-semibold text-[#031018] disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Approve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => act(plan, "rejected")}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-os-line bg-os-raised px-3.5 text-xs font-semibold text-os-danger disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" /> Reject
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
