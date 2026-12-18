"use client";

import { useState, useTransition } from "react";
import { HeartPulse, Loader2, Plus, ShieldAlert, Stethoscope } from "lucide-react";
import { addInjuryAction, resolveInjuryAction } from "@/app/actions/wellness";
import { cn } from "@/lib/utils";

type InjuryRow = {
  id: string;
  area: string;
  description: string | null;
  painLevel: number;
  status: string;
  startedOn: string;
  expectedWeeks: number;
};

type InjuryPlan = {
  area: string;
  areaLabel: string;
  painLevel: number;
  avoidExercises: string[];
  physio: { name: string; dose: string; how: string }[];
  schedule: { week: number; phase: string; focus: string; intensity: string }[];
  redFlags: string[];
  precautions: string[];
};

const AREAS = [
  { id: "knee", label: "Knee" },
  { id: "shoulder", label: "Shoulder" },
  { id: "lower_back", label: "Lower back" },
  { id: "wrist", label: "Wrist" },
  { id: "ankle", label: "Ankle" },
  { id: "elbow", label: "Elbow" },
  { id: "hip", label: "Hip" },
  { id: "neck", label: "Neck" },
];

export default function InjuryPanel({
  injuries,
  active,
}: {
  injuries: InjuryRow[];
  active: { injury: InjuryRow; plan: InjuryPlan; weekNumber: number; totalWeeks: number } | null;
}) {
  const [area, setArea] = useState("knee");
  const [pain, setPain] = useState(4);
  const [weeks, setWeeks] = useState("4");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  const submit = () => {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const res = await addInjuryAction({
        area,
        description: description.trim() || undefined,
        painLevel: pain,
        expectedWeeks: Math.max(1, Math.min(12, parseInt(weeks, 10) || 4)),
      });
      if (res.ok) {
        setSaved(true);
        setDescription("");
      } else setError(res.error ?? "Injury could not be saved");
    });
  };

  const resolve = (id: string) => {
    setError(null);
    startTransition(async () => {
      const res = await resolveInjuryAction(id);
      if (!res.ok) setError(res.error ?? "Could not update injury");
    });
  };

  const inputCls =
    "h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50";

  return (
    <div className="space-y-4">
      {active ? (
        <section className="rounded-2xl border border-os-warning/40 bg-os-warning/5 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-os-warning" />
            <h2 className="text-[13px] font-semibold text-os-text">
              Injury mode active: {active.plan.areaLabel}
            </h2>
            <span className="ml-auto rounded-full border border-os-warning/40 bg-os-warning/10 px-2 py-0.5 text-[10px] font-semibold text-os-warning">
              Week {active.weekNumber} of {active.totalWeeks} - pain {active.injury.painLevel}/10
            </span>
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-os-secondary">
            Your workout plan is automatically modified: exercises that load the {active.plan.areaLabel.toLowerCase()} are swapped for safe
            alternatives, and your AI Coach is told about this injury. This is general fitness guidance, not a medical diagnosis.
          </p>

          <div className="mt-3 rounded-xl border border-os-line bg-os-surface p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Exercises to avoid for now</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {active.plan.avoidExercises.map((e) => (
                <span key={e} className="rounded-full border border-os-danger/30 bg-os-danger/10 px-2 py-0.5 text-[10.5px] text-os-danger">
                  {e}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-3">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-os-muted">
              <Stethoscope className="h-3.5 w-3.5" /> Daily physio (stop if pain increases)
            </p>
            <ul className="mt-2 space-y-2">
              {active.plan.physio.map((p) => (
                <li key={p.name} className="rounded-xl border border-os-line bg-os-surface px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-os-text">{p.name}</span>
                    <span className="shrink-0 text-[10.5px] tabular-nums text-os-accent">{p.dose}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-os-muted">{p.how}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Gradual return schedule</p>
            <ol className="mt-2 space-y-1.5">
              {active.plan.schedule.map((s) => (
                <li
                  key={s.week}
                  className={cn(
                    "rounded-xl border px-3 py-2",
                    s.week === active.weekNumber ? "border-os-accent/40 bg-os-accent/10" : "border-os-line bg-os-surface"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-os-text">
                      Week {s.week}: {s.phase}
                    </span>
                    {s.week === active.weekNumber && (
                      <span className="text-[9.5px] font-bold uppercase tracking-wider text-os-accent">This week</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-os-secondary">{s.focus}</p>
                  <p className="mt-0.5 text-[10.5px] text-os-muted">Intensity: {s.intensity}</p>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-3 rounded-xl border border-os-danger/30 bg-os-danger/5 p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-os-danger">See a doctor or physio if you notice</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-os-secondary">
              {active.plan.redFlags.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => resolve(active.injury.id)}
              disabled={pending}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-os-success/40 bg-os-success/10 px-3 text-[11px] font-semibold text-os-success disabled:opacity-50"
            >
              {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <HeartPulse className="h-3 w-3" />}
              Mark as recovered
            </button>
            <span className="text-[10.5px] text-os-muted">Only mark recovered when you are pain-free in daily activities and training.</span>
          </div>
          {error && <p className="mt-2 text-[11px] text-os-danger">{error}</p>}
        </section>
      ) : (
        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold text-os-text">
            <HeartPulse className="h-4 w-4 text-os-accent" /> No active injury
          </h2>
          <p className="mt-1 text-[11.5px] text-os-muted">
            Report an injury below and your workout plan, AI Coach and daily guidance will adapt around it.
          </p>
        </section>
      )}

      {!active && (
        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <h2 className="text-[13px] font-semibold text-os-text">Report an injury</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Area</span>
              <select value={area} onChange={(e) => setArea(e.target.value)} className={inputCls}>
                {AREAS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Expected recovery (weeks)</span>
              <input inputMode="numeric" value={weeks} onChange={(e) => setWeeks(e.target.value)} className={inputCls} />
            </label>
            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Pain level</span>
                <span className="text-[11px] font-semibold tabular-nums text-os-text">{pain}/10</span>
              </div>
              <input type="range" min={1} max={10} value={pain} onChange={(e) => setPain(Number(e.target.value))} className="w-full accent-os-accent" />
              <div className="flex justify-between text-[9.5px] text-os-muted">
                <span>1 - mild</span>
                <span>10 - severe</span>
              </div>
            </div>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">What happened? (optional)</span>
              <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="Twisted knee during squats two days ago" className={inputCls} />
            </label>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={submit}
              disabled={pending}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
            >
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Activate injury mode
            </button>
            {saved && <span className="text-[11px] text-os-success">Injury saved. Plan modified.</span>}
            {error && <span className="text-[11px] text-os-danger">{error}</span>}
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-os-muted">
            Severe pain, swelling, deformity, numbness or an injury that stops you moving a joint needs a doctor first. Injury mode only
            helps you train around minor issues.
          </p>
        </section>
      )}

      {injuries.length > 0 && (
        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <h2 className="text-[13px] font-semibold text-os-text">Injury history</h2>
          <ul className="mt-2 divide-y divide-os-line/70">
            {injuries.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-os-text">
                    {AREAS.find((a) => a.id === i.area)?.label ?? i.area}{" "}
                    <span className="font-normal text-os-muted">- pain {i.painLevel}/10 - started {i.startedOn}</span>
                  </p>
                  {i.description && <p className="truncate text-[11px] text-os-muted">{i.description}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider",
                      i.status === "active"
                        ? "border-os-warning/40 bg-os-warning/10 text-os-warning"
                        : "border-os-success/40 bg-os-success/10 text-os-success"
                    )}
                  >
                    {i.status}
                  </span>
                  {i.status !== "recovered" && (
                    <button
                      type="button"
                      onClick={() => resolve(i.id)}
                      disabled={pending}
                      className="text-[10.5px] font-semibold text-os-accent hover:underline disabled:opacity-50"
                    >
                      Mark recovered
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
