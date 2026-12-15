"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, Check, ChevronDown, Dumbbell, Play } from "lucide-react";
import { SIGNATURE_PROGRAMS } from "@/lib/os/workout";
import { setActiveProgramAction } from "@/app/actions/coaching";
import { cn } from "@/lib/utils";

export type SerializedProgramDay = { title: string; exercises: string[] };

const GOALS: { id: string; label: string }[] = [
  { id: "all", label: "All goals" },
  { id: "fat_loss", label: "Fat loss" },
  { id: "lean_gain", label: "Muscle gain" },
  { id: "bulk", label: "Bulk" },
  { id: "recomp", label: "Recomp" },
  { id: "maintain", label: "Maintain" },
];

export default function ProgramsPanel({
  plans = {},
  activeProgramId = null,
}: {
  /** Precomputed on the server (programId -> days with exercise names). Keeps
   *  the 674-exercise pool out of the client payload for a faster APK load. */
  plans?: Record<string, SerializedProgramDay[]>;
  activeProgramId?: string | null;
}) {
  const router = useRouter();
  const [goal, setGoal] = useState("all");
  const [level, setLevel] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();

  const setProgram = (id: string | null) => {
    setBusy(true);
    startTransition(async () => {
      const res = await setActiveProgramAction(id);
      setBusy(false);
      if (res.ok) router.refresh();
    });
  };

  const filtered = useMemo(
    () =>
      SIGNATURE_PROGRAMS.filter(
        (p) =>
          (goal === "all" || p.goal === goal || (goal === "fat_loss" && p.goal === "fat_loss_aggressive")) &&
          (level === "all" || p.level === level)
      ),
    [goal, level]
  );

  const planFor = (p: (typeof SIGNATURE_PROGRAMS)[number]) => plans[p.id] ?? [];

  const selectCls =
    "rounded-lg border border-os-line bg-os-raised px-2.5 py-1.5 text-[11px] text-os-text outline-none focus:border-os-accent/50";

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select value={goal} onChange={(e) => setGoal(e.target.value)} className={selectCls} aria-label="Goal filter">
          {GOALS.map((g) => (
            <option key={g.id} value={g.id}>{g.label}</option>
          ))}
        </select>
        <select value={level} onChange={(e) => setLevel(e.target.value)} className={selectCls} aria-label="Level filter">
          <option value="all">All levels</option>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
        <span className="text-[10px] text-os-muted">{filtered.length} programs</span>
      </div>

      <div className="space-y-2">
        {filtered.map((p) => {
          const open = openId === p.id;
          return (
            <div key={p.id} className="rounded-xl border border-os-line bg-os-raised/40">
              <button
                type="button"
                onClick={() => setOpenId(open ? null : p.id)}
                className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-os-accent-soft text-os-accent">
                  <Dumbbell className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-os-text">{p.name}</span>
                  <span className="block truncate text-[10.5px] text-os-muted">{p.focus}</span>
                </span>
                <span className="hidden shrink-0 items-center gap-1 text-[10px] text-os-muted sm:inline-flex">
                  <CalendarRange className="h-3 w-3" /> {p.daysPerWeek}d · {p.weeks}wk
                </span>
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-os-muted transition-transform", open && "rotate-180")} />
              </button>

              {open && (
                <div className="border-t border-os-line px-3.5 py-3">
                  <p className="mb-2 text-[10px] uppercase tracking-wider text-os-muted">
                    {p.level} · {p.equipment} · goal {p.goal.replace(/_/g, " ")}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {planFor(p).map((day) => (
                      <div key={day.title} className="rounded-lg border border-os-line bg-os-surface px-3 py-2">
                        <p className="text-[11px] font-semibold text-os-text">{day.title}</p>
                        <p className="mt-1 text-[10.5px] leading-relaxed text-os-muted">
                          {day.exercises.join(" · ") || "—"}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {activeProgramId === p.id ? (
                      <>
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300">
                          <Check className="h-3.5 w-3.5" /> Active program — today&apos;s workout follows this split
                        </span>
                        <button
                          type="button"
                          disabled={busy || pending}
                          onClick={() => setProgram(null)}
                          className="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/60 transition hover:text-white disabled:opacity-50"
                        >
                          Stop program
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || pending}
                        onClick={() => setProgram(p.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-os-accent px-3.5 py-2 text-[11.5px] font-semibold text-white transition hover:bg-os-accent-strong disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" /> Start this program
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <p className="py-6 text-center text-[11.5px] text-os-muted">No programs under this filter. Try "All goals".</p>
        )}
      </div>
    </div>
  );
}
