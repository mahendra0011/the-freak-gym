"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { importHealthAction } from "@/app/actions/wearables";
import { todayIST } from "@/lib/os/membership";

export default function WearableImportPanel() {
  const router = useRouter();
  const today = todayIST();
  const [date, setDate] = useState(today);
  const [steps, setSteps] = useState("");
  const [sleep, setSleep] = useState("");
  const [hr, setHr] = useState("");
  const [kcal, setKcal] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  const save = () => {
    setError(null);
    setSaved(false);
    const num = (s: string) => {
      const clean = s.trim().replace(/,/g, "");
      if (clean === "") return null;
      const n = Number(clean);
      return Number.isFinite(n) ? n : null;
    };
    startTransition(async () => {
      const res = await importHealthAction({
        date,
        source: "manual",
        steps: num(steps),
        sleepHours: num(sleep),
        restingHr: num(hr),
        activeKcal: num(kcal),
      });
      if (res.ok) {
        setSaved(true);
        setSteps("");
        setSleep("");
        setHr("");
        setKcal("");
        router.refresh();
      } else setError(res.error ?? "Import failed");
    });
  };

  const inputCls =
    "h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50";

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Date</span>
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Steps</span>
          <input inputMode="numeric" value={steps} onChange={(e) => setSteps(e.target.value)} placeholder="8,500" className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Active kcal</span>
          <input inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="320" className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Sleep (hours)</span>
          <input inputMode="decimal" value={sleep} onChange={(e) => setSleep(e.target.value)} placeholder="7.5" className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Resting HR</span>
          <input inputMode="numeric" value={hr} onChange={(e) => setHr(e.target.value)} placeholder="68" className={inputCls} />
        </label>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Save day
        </button>
        {saved && <span className="text-[11px] text-os-success">Saved ✓</span>}
        {error && <span className="text-[11px] text-os-danger">{error}</span>}
      </div>

      <p className="mt-2 text-[10.5px] text-os-muted">
        Manual entry above saves to your stats. Automatic sync from phone health (Apple
        Health / Health Connect) is not built into the app yet — a companion app can
        <code className="mx-1 rounded bg-os-raised px-1 py-0.5 font-mono text-[10px]">POST /api/v1/wearables/import</code>
        daily samples here (with member login).
      </p>
    </div>
  );
}
