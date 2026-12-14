"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordMetricAction } from "@/app/actions/coaching";
import { Button } from "@/components/ui/button";

export default function MetricPanel() {
  const router = useRouter();
  const [weight, setWeight] = useState("");
  const [waist, setWaist] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [pending, startTransition] = useTransition();

  const save = () => {
    const w = weight ? Number(weight) : undefined;
    const wa = waist ? Number(waist) : undefined;
    if (w == null && wa == null) {
      setError("Weight ya waist me se ek value daalo");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await recordMetricAction({ weightKg: w, waistCm: wa });
      if (res.ok) {
        setOk(true);
        setWeight("");
        setWaist("");
        router.refresh();
      } else setError(res.error ?? "Metric save nahi hua");
    });
  };

  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="block">
        <span className="mb-1 block text-[10.5px] font-medium text-os-secondary">Weight (kg)</span>
        <input
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          inputMode="decimal"
          placeholder="72"
          className="h-9 w-24 rounded-xl border border-os-line bg-os-inset px-2 text-[12px] text-os-text outline-none"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-[10.5px] font-medium text-os-secondary">Waist (cm)</span>
        <input
          value={waist}
          onChange={(e) => setWaist(e.target.value)}
          inputMode="decimal"
          placeholder="82"
          className="h-9 w-24 rounded-xl border border-os-line bg-os-inset px-2 text-[12px] text-os-text outline-none"
        />
      </label>
      <Button type="button" onClick={save} disabled={pending}>
        {pending ? "Saving…" : "Log today"}
      </Button>
      {ok && <span className="text-[11px] text-os-success">Saved</span>}
      {error && <span className="text-[11px] text-os-danger">{error}</span>}
    </div>
  );
}
