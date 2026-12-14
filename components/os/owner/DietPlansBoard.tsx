"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { approveDietAction, generateDietForMemberAction } from "@/app/actions/coaching";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/os/owner/OwnerModule";
import type { DietPlanRow, MemberCoachingRow } from "@/lib/os/coaching";

const STATUS_TONE: Record<string, "ok" | "warn" | "bad" | "neutral"> = {
  approved: "ok",
  draft: "warn",
  rejected: "bad",
};

export default function DietPlansBoard({
  members,
  plans,
}: {
  members: MemberCoachingRow[];
  plans: DietPlanRow[];
}) {
  const router = useRouter();
  const [memberId, setMemberId] = useState(members[0]?.memberId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const selected = members.find((m) => m.memberId === memberId);

  const generate = () => {
    if (!memberId) {
      setError("Member select karo");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await generateDietForMemberAction(memberId);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Diet plan nahi bana");
    });
  };

  const setStatus = (plan: DietPlanRow, status: "approved" | "rejected") => {
    setError(null);
    startTransition(async () => {
      const res = await approveDietAction({ planId: plan.id, status, memberId: plan.memberId });
      if (res.ok) router.refresh();
      else setError(res.error ?? "Update nahi hua");
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block min-w-56">
            <span className="mb-1 block text-[11px] font-medium text-os-secondary">Member</span>
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
            >
              {members.length === 0 && <option value="">No members yet</option>}
              {members.map((m) => (
                <option key={m.memberId} value={m.memberId}>
                  {m.memberName} · {m.memberCode}
                </option>
              ))}
            </select>
          </label>
          <Button type="button" onClick={generate} disabled={pending || !memberId}>
            {pending ? "Generating…" : "Generate 7-day plan"}
          </Button>
          {selected && (
            <p className="text-[11px] text-os-muted">
              {selected.goal ?? "no goal"} · {selected.dietType ?? "veg"} ·{" "}
              {selected.calories ? `${selected.calories} kcal` : "no targets"}
              {selected.allergies ? ` · allergies: ${selected.allergies}` : ""}
            </p>
          )}
        </div>
        {error && <p className="mt-2 text-[11.5px] text-os-danger">{error}</p>}
        {selected && !selected.goal && (
          <p className="mt-2 rounded-xl border border-os-warning/30 bg-os-warning-soft px-3 py-2 text-[11.5px] text-os-warning">
            Member ne onboarding complete nahi kiya — safe diet generate nahi hogi.
          </p>
        )}
      </div>

      <div className="space-y-2">
        {plans.length === 0 && (
          <div className="rounded-2xl border border-os-line bg-os-surface px-5 py-10 text-center">
            <p className="text-[13px] font-semibold text-os-text">Abhi koi diet plan nahi hai</p>
            <p className="mt-1 text-[11.5px] text-os-muted">
              Member select karke 7-day plan generate karo. Plan draft rahega jab tak approve na ho.
            </p>
          </div>
        )}
        {plans.map((p) => (
          <div
            key={p.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-os-line bg-os-surface px-4 py-3"
          >
            <div>
              <p className="text-[13px] font-semibold text-os-text">
                {p.memberName} <span className="font-mono text-[11px] text-os-muted">{p.memberCode}</span>
              </p>
              <p className="mt-0.5 text-[11px] text-os-muted">
                Week of {p.weekStart} · {p.meals} meals · avg {p.kcal} kcal/day
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Tag tone={STATUS_TONE[p.status] ?? "neutral"}>{p.status}</Tag>
              {p.status !== "approved" && (
                <Button size="sm" onClick={() => setStatus(p, "approved")} disabled={pending}>
                  Approve
                </Button>
              )}
              {p.status !== "rejected" && (
                <Button size="sm" variant="secondary" onClick={() => setStatus(p, "rejected")} disabled={pending}>
                  Reject
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
