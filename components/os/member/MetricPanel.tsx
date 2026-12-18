"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordMetricAction } from "@/app/actions/coaching";
import { Button } from "@/components/ui/button";

const FIELDS: { key: keyof Fields; label: string; placeholder: string }[] = [
  { key: "weight", label: "Weight (kg)", placeholder: "72" },
  { key: "waist", label: "Waist (cm)", placeholder: "82" },
  { key: "chest", label: "Chest (cm)", placeholder: "98" },
  { key: "arms", label: "Arms (cm)", placeholder: "34" },
  { key: "thighs", label: "Thighs (cm)", placeholder: "56" },
];

type Fields = {
  weight: string;
  waist: string;
  chest: string;
  arms: string;
  thighs: string;
};

export default function MetricPanel() {
  const router = useRouter();
  const [values, setValues] = useState<Fields>({ weight: "", waist: "", chest: "", arms: "", thighs: "" });
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [pending, startTransition] = useTransition();

  const set = (k: keyof Fields, v: string) => setValues((prev) => ({ ...prev, [k]: v }));

  const save = () => {
    const num = (v: string) => (v.trim() ? Number(v) : undefined);
    const payload = {
      weightKg: num(values.weight),
      waistCm: num(values.waist),
      chestCm: num(values.chest),
      armsCm: num(values.arms),
      thighsCm: num(values.thighs),
    };
    if (Object.values(payload).every((v) => v == null)) {
      setError("Enter at least one measurement");
      return;
    }
    for (const v of Object.values(payload)) {
      if (v != null && (!Number.isFinite(v) || v <= 0)) {
        setError("Measurements must be positive numbers");
        return;
      }
    }
    setError(null);
    setOk(false);
    startTransition(async () => {
      const res = await recordMetricAction(payload);
      if (res.ok) {
        setOk(true);
        setValues({ weight: "", waist: "", chest: "", arms: "", thighs: "" });
        router.refresh();
      } else setError(res.error ?? "Metric could not be saved");
    });
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {FIELDS.map((f) => (
          <label key={f.key} className="block">
            <span className="mb-1 block text-[10.5px] font-medium text-os-secondary">{f.label}</span>
            <input
              value={values[f.key]}
              onChange={(e) => set(f.key, e.target.value)}
              inputMode="decimal"
              placeholder={f.placeholder}
              className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-2.5 text-[12px] text-os-text outline-none focus:border-os-accent/50"
            />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Log measurements"}
        </Button>
        {ok && <span className="text-[11px] text-os-success">Saved</span>}
        {error && <span className="text-[11px] text-os-danger">{error}</span>}
      </div>
    </div>
  );
}
