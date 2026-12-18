"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Droplets, Minus, Plus } from "lucide-react";
import { logWaterAction } from "@/app/actions/coaching";

/**
 * Daily water tracker: 1 glass = 250 ml. Calls logWaterAction and refreshes
 * the server view so the dashboard and diet page stay in sync.
 */
export default function WaterTracker({
  glasses: initialGlasses,
  targetGlasses,
}: {
  glasses: number;
  targetGlasses: number;
}) {
  const router = useRouter();
  const [glasses, setGlasses] = useState(initialGlasses);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const target = Math.max(1, targetGlasses);

  const change = (delta: number) => {
    setError(null);
    startTransition(async () => {
      const res = await logWaterAction(delta);
      if (res.ok && res.glasses != null) {
        setGlasses(res.glasses);
        router.refresh();
      } else {
        setError(res.error ?? "Water intake could not be saved");
      }
    });
  };

  const pct = Math.min(100, Math.round((glasses / target) * 100));

  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Water intake</p>
        <Droplets className="h-4 w-4 text-sky-400" />
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <p className="text-[22px] font-semibold tabular-nums text-os-text">{glasses}</p>
        <p className="text-[12px] text-os-muted">/ {target} glasses · {(glasses * 250) / 1000} L</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-os-raised">
        <div className="h-full rounded-full bg-sky-400 transition-all" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => change(-1)}
          disabled={pending || glasses <= 0}
          aria-label="Remove one glass of water"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-os-line bg-os-raised text-os-secondary disabled:opacity-40"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => change(1)}
          disabled={pending}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 text-[11.5px] font-semibold text-sky-300 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" /> Add glass (250 ml)
        </button>
      </div>
      {pct >= 100 && <p className="mt-2 text-[10.5px] text-os-success">Daily hydration target reached.</p>}
      {error && <p className="mt-1 text-[10.5px] text-os-danger">{error}</p>}
    </div>
  );
}
