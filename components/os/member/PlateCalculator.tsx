"use client";

import { useMemo, useState } from "react";
import { Calculator } from "lucide-react";

const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

/** Barbell plate calculator: target weight (incl. bar) -> plates per side. */
export default function PlateCalculator() {
  const [target, setTarget] = useState("60");
  const [bar, setBar] = useState("20");

  const result = useMemo(() => {
    const total = Number(target);
    const barKg = Number(bar) || 20;
    if (!Number.isFinite(total) || total <= 0) return { error: "Enter a target weight" as const };
    if (total < barKg) return { error: `Target is lighter than the ${barKg} kg bar` as const };
    let perSide = (total - barKg) / 2;
    const used: { plate: number; count: number }[] = [];
    for (const p of PLATES) {
      const count = Math.floor(perSide / p + 1e-9);
      if (count > 0) {
        used.push({ plate: p, count });
        perSide -= count * p;
      }
    }
    const loaded = used.reduce((a, u) => a + u.plate * u.count * 2, 0) + barKg;
    return { used, loaded, remainder: Math.round(perSide * 100) / 100 };
  }, [target, bar]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="mb-1 block text-[10.5px] font-medium text-os-secondary">Target total (kg)</span>
          <input
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            inputMode="decimal"
            className="h-9 w-24 rounded-xl border border-os-line bg-os-inset px-2.5 text-[12px] text-os-text outline-none"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10.5px] font-medium text-os-secondary">Bar (kg)</span>
          <input
            value={bar}
            onChange={(e) => setBar(e.target.value)}
            inputMode="decimal"
            className="h-9 w-20 rounded-xl border border-os-line bg-os-inset px-2.5 text-[12px] text-os-text outline-none"
          />
        </label>
      </div>
      {"error" in result ? (
        <p className="text-[11px] text-os-danger">{result.error}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <Calculator className="h-3.5 w-3.5 text-os-accent" />
          <span className="text-os-muted">Per side:</span>
          {result.used.length === 0 ? (
            <span className="text-os-secondary">empty bar</span>
          ) : (
            result.used.map((u) => (
              <span key={u.plate} className="rounded-md border border-os-line bg-os-raised px-1.5 py-0.5 font-semibold tabular-nums text-os-text">
                {u.count} × {u.plate} kg
              </span>
            ))
          )}
          <span className="text-os-muted">
            · loaded {result.loaded} kg
            {result.remainder > 0.01 ? ` (closest; ${result.remainder} kg/side left over)` : ""}
          </span>
        </div>
      )}
    </div>
  );
}
