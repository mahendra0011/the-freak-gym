"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { swapMealAction } from "@/app/actions/coaching";

/** One-tap swap of a single meal on the approved plan (same category, diet-safe). */
export default function SwapMealButton({ mealId }: { mealId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const swap = () => {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const res = await swapMealAction(mealId);
      if (res.ok) {
        setMessage(res.suggestion ?? "Meal swapped");
        router.refresh();
      } else {
        setError(res.error ?? "Meal could not be swapped");
      }
    });
  };

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={swap}
        disabled={pending}
        title="Swap for a similar meal"
        className="inline-flex items-center gap-1 rounded-md border border-os-line bg-os-raised px-1.5 py-0.5 text-[10px] font-medium text-os-secondary transition hover:border-os-accent/40 disabled:opacity-50"
      >
        <RefreshCw className={pending ? "h-2.5 w-2.5 animate-spin" : "h-2.5 w-2.5"} />
        {pending ? "Swapping" : "Swap"}
      </button>
      {message && <span className="mt-0.5 max-w-[220px] text-right text-[9.5px] text-os-success">{message}</span>}
      {error && <span className="mt-0.5 max-w-[220px] text-right text-[9.5px] text-os-danger">{error}</span>}
    </span>
  );
}
