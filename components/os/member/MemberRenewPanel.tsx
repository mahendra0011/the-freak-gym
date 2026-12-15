"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { memberRenewAction } from "@/app/actions/membership";

export type RenewPlanOption = { id: string; name: string; priceLabel: string; durationLabel: string };

export default function MemberRenewPanel({ plans }: { plans: RenewPlanOption[] }) {
  const router = useRouter();
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (plans.length === 0) {
    return (
      <p className="text-[12px] text-white/50">
        No plans are available to renew online right now. Please renew at reception.
      </p>
    );
  }

  const renew = () => {
    setError(null);
    startTransition(async () => {
      const res = await memberRenewAction(planId);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Renewal failed. Please try again");
    });
  };

  return (
    <div className="space-y-2.5">
      <label className="block text-[11px] font-medium text-white/50" htmlFor="renew-plan">
        Choose your renewal plan
      </label>
      <select
        id="renew-plan"
        value={planId}
        onChange={(e) => setPlanId(e.target.value)}
        className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 text-[13px] text-white outline-none focus:border-[#0a8cff]/50"
      >
        {plans.map((p) => (
          <option key={p.id} value={p.id} className="bg-[#0b0f14]">
            {p.name} — {p.priceLabel} · {p.durationLabel}
          </option>
        ))}
      </select>
      {error && (
        <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]">{error}</p>
      )}
      <button
        type="button"
        onClick={renew}
        disabled={pending || !planId}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-os-accent text-[13px] font-semibold text-white transition hover:bg-os-accent-strong disabled:opacity-50"
      >
        <RefreshCw className="h-4 w-4" /> {pending ? "Creating invoice…" : "Renew now"}
      </button>
      <p className="text-[10.5px] leading-relaxed text-white/35">
        Renewing creates your invoice instantly — pay online below or at reception. Your
        new plan period starts right after your current plan ends.
      </p>
    </div>
  );
}
