import type { Metadata } from "next";
import Link from "next/link";
import { Activity, BookOpen, Flame, HeartPulse, Trophy } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import {
  getCoaching,
  listExerciseLastPerformance,
  listExercises,
  listWorkoutHistory,
} from "@/lib/os/coaching";
import { listCardioSessions } from "@/lib/os/cardio";
import { CARDIO_LABELS, formatDuration, formatPace, type CardioActivity } from "@/lib/os/cardioMath";
import WorkoutLogPanel from "@/components/os/member/WorkoutLogPanel";
import CardioTracker from "@/components/os/member/CardioTracker";
import PlateCalculator from "@/components/os/member/PlateCalculator";
import ProgramsPanel, { type SerializedProgramDay } from "@/components/os/member/ProgramsPanel";
import FormCheckPanel from "@/components/os/member/FormCheckPanel";
import { generateWorkoutPlan, SIGNATURE_PROGRAMS } from "@/lib/os/workout";
import { listFormCheckSubmissions } from "@/lib/os/form-checks";
import { DeleteCardioButton, DeleteSetButton } from "@/components/os/member/DeleteButtons";
import JoinGymCard from "@/components/os/member/JoinGymCard";
import { formatDateIST } from "@/lib/os/format";
import VoiceCoach from "@/components/os/member/VoiceCoach";
import { getActiveInjuryPlan } from "@/lib/os/wellness";
import { adaptExercisesForInjury } from "@/lib/os/injuryPlan";
import { normalizeLang } from "@/lib/os/i18n";

export const metadata: Metadata = { title: "Workout" };

const SET_TYPE_BADGE: Record<string, { label: string; cls: string }> = {
  warmup: { label: "Warm-up", cls: "border-amber-400/30 bg-amber-400/10 text-amber-200" },
  drop: { label: "Drop", cls: "border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-200" },
  superset: { label: "Superset", cls: "border-sky-400/30 bg-sky-400/10 text-sky-200" },
};

export default async function MemberWorkoutPage() {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return <div className="space-y-4"><h1 className="text-2xl font-semibold text-os-text">Workout</h1><JoinGymCard /></div>;
  }
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return <div className="space-y-4"><h1 className="text-2xl font-semibold text-os-text">Workout</h1><p className="text-[12px] text-os-muted">Join the gym first.</p><JoinGymCard /></div>;
  }

  const [coaching, history, exercises, formChecks, cardio] = await Promise.all([
    getCoaching(user.gymId, memberId),
    listWorkoutHistory(user.gymId, memberId, 8),
    listExercises(user.gymId),
    listFormCheckSubmissions(user.gymId, { memberId, limit: 8 }).catch(() => []),
    listCardioSessions(user.gymId, memberId, 8).catch(() => []),
  ]);

  const injuryView = await getActiveInjuryPlan(user.gymId, memberId).catch(() => null);
  const names = exercises.map((e) => e.name);
  const lastPerfById = await listExerciseLastPerformance(user.gymId, memberId, names).catch(
    () => ({}) as Record<string, { weightKg: number; reps: number; rpe: number | null; date: string }>
  );
  const lastPerf: Record<string, { weightKg: number; reps: number; date: string }> = {};
  for (const [k, v] of Object.entries(lastPerfById)) {
    lastPerf[k] = { weightKg: v.weightKg, reps: v.reps, date: v.date };
  }

  // Precompute program splits on the server so the full 674-exercise pool
  // never ships to the phone (biggest payload cut for APK smoothness).
  const programPlans: Record<string, SerializedProgramDay[]> = {};
  const programSource = exercises.map((e) => ({
    name: e.name,
    musclePrimary: e.musclePrimary,
    muscleSecondary: e.muscleSecondary ?? undefined,
    equipment: e.equipment,
    difficulty: e.difficulty,
  }));
  for (const p of SIGNATURE_PROGRAMS) {
    programPlans[p.id] = generateWorkoutPlan(p.daysPerWeek, p.equipment, programSource).map((d) => ({
      title: d.title,
      exercises: d.exercises.map((e) => e.name),
    }));
  }
  // Injury mode: swap exercises that load an active injury for safe same-muscle picks.
  const todayExercises = coaching.todayWorkout?.exercises ?? [];
  const exercisePool = exercises.map((e) => ({ name: e.name, musclePrimary: e.musclePrimary }));
  const injuryAdapt = adaptExercisesForInjury(todayExercises, exercisePool, injuryView?.plan ?? null);
  const plannedExercises = injuryAdapt.allowed;
  const langHi = normalizeLang(user.language) === "hi";

  const recovery = coaching.recovery;
  const weakest = [...recovery].sort((a, b) => a.recoveredPct - b.recoveredPct)[0];
  const bodyWeightKg = Number(coaching.goal?.weightKg ?? 70) || 70;

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl border border-os-line bg-os-surface">
        <img
          src="/images/generated/workout-session-banner.jpg"
          alt="Strength workout session"
          className="h-36 w-full object-cover opacity-45 sm:h-44"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#05070a] via-[#05070a]/80 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-center px-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7cc4ff]">Training</p>
          <h1 className="mt-0.5 text-[24px] font-semibold tracking-[-0.03em] text-white sm:text-[26px]">
            Today&apos;s workout
          </h1>
          <p className="mt-1 text-[12px] text-white/70">
            {coaching.goal?.experience ?? "beginner"} - {coaching.goal?.equipment ?? "gym"} -{" "}
            {coaching.goal?.daysPerWeek ?? 4} days/week
          </p>
        </div>
      </div>

      {injuryView && (
        <div className="rounded-xl border border-os-danger/40 bg-os-danger/10 px-4 py-3 text-[11.5px] leading-relaxed text-os-secondary">
          <span className="font-semibold text-os-danger">Injury mode active: {injuryView.plan.areaLabel} (pain {injuryView.injury.painLevel}/10, week {injuryView.weekNumber} of {injuryView.totalWeeks}).</span>{" "}
          Your plan below is automatically modified to avoid loading it.{" "}
          <Link href="/member/wellness?tab=injury" className="font-semibold text-os-accent hover:underline">Open injury plan and physio</Link>
        </div>
      )}

      {coaching.goal?.injuries && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-[11.5px] leading-relaxed text-amber-100">
          <span className="font-semibold">Training caution:</span> you listed &ldquo;{coaching.goal.injuries}&rdquo;. Avoid
          painful ranges, use the alternatives your trainer suggests, and stop if pain increases.
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-os-muted">
            <Activity className="h-3.5 w-3.5 text-os-accent" /> Readiness
          </div>
          <p className="mt-2 text-[22px] font-semibold text-os-text tabular-nums">
            {coaching.readiness != null ? `${coaching.readiness}%` : "-"}
          </p>
          <p className="mt-1 text-[11px] text-os-muted">
            {weakest ? `${weakest.muscle} recovery ${weakest.recoveredPct}%` : "Log sets to see recovery"}
          </p>
        </div>
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-os-muted">
            <Flame className="h-3.5 w-3.5 text-os-warning" /> Today&apos;s split
          </div>
          <p className="mt-2 text-[15px] font-semibold text-os-text">{coaching.todayWorkout?.title ?? "Rest day"}</p>
          <p className="mt-1 text-[11px] text-os-muted">
            {plannedExercises.length} exercises
            {injuryAdapt.replaced.length > 0 ? " (injury-modified)" : ""}
          </p>
        </div>
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-os-muted">
            <Trophy className="h-3.5 w-3.5 text-os-success" /> PRs
          </div>
          <p className="mt-2 text-[22px] font-semibold text-os-text tabular-nums">{coaching.recentPrs.length}</p>
          <p className="mt-1 truncate text-[11px] text-os-muted">{coaching.recentPrs[0] ?? "Set your first PR"}</p>
        </div>
      </div>

      {coaching.todayWorkout && (
        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-os-text">{coaching.todayWorkout.title}</h2>
            <a href="#log-set" className="os-btn os-btn-primary os-btn-sm">
              Start guided session
            </a>
          </div>
          <div className="mt-2.5 divide-y divide-os-line/70 rounded-xl border border-os-line bg-os-raised/60">
            {plannedExercises.map((e, i) => {
              const prev = lastPerf[e.name.toLowerCase()];
              return (
                <div key={e.name} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-os-accent/15 text-[10px] font-bold text-os-accent">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-medium text-os-text">{e.name}</p>
                      <p className="text-[10px] capitalize text-os-muted">
                        {e.musclePrimary}
                        {e.muscleSecondary ? ` - ${e.muscleSecondary}` : ""} - {e.equipment} - {e.difficulty}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10.5px] tabular-nums text-os-muted">
                    {prev ? `Last: ${prev.weightKg} kg x ${prev.reps}` : "No previous log"}
                  </span>
                </div>
              );
            })}
          </div>
          {injuryAdapt.replaced.length > 0 && (
            <div className="mt-2 rounded-xl border border-os-warning/30 bg-os-warning/10 px-3 py-2 text-[11px] leading-relaxed text-os-secondary">
              <span className="font-semibold text-os-warning">Swapped for your {injuryView?.plan.areaLabel.toLowerCase()} injury:</span>{" "}
              {injuryAdapt.replaced.map((r) => (r.to ? r.from + " -> " + r.to : r.from + " (skipped)")).join("; ")}.
            </div>
          )}
          <div className="mt-3 grid gap-2 text-[10.5px] leading-relaxed text-os-muted sm:grid-cols-2">
            <p className="rounded-xl border border-os-line px-3 py-2">
              <span className="font-semibold text-os-secondary">Warm-up:</span> 5 min easy cardio + 1-2 light sets of the
              first exercise (about 50% and 70% of working weight).
            </p>
            <p className="rounded-xl border border-os-line px-3 py-2">
              <span className="font-semibold text-os-secondary">Cool-down:</span> 5 min walk and gentle static stretches
              for the muscles you trained, 20-30 seconds each.
            </p>
          </div>
        </section>
      )}

      {plannedExercises.length > 0 && (
        <VoiceCoach
          lang={langHi ? "hi" : "en"}
          exercises={plannedExercises.map((e) => ({ name: e.name, sets: 3, reps: "8-12", restSec: 90 }))}
        />
      )}

      <Link
        href="/member/workout/library"
        className="flex items-center justify-between gap-3 rounded-2xl border border-os-line bg-os-surface p-4 transition hover:border-os-accent/40"
      >
        <div className="flex items-center gap-3">
          <BookOpen className="h-5 w-5 text-os-accent" />
          <div>
            <p className="text-[13px] font-semibold text-os-text">Exercise library</p>
            <p className="text-[11px] text-os-muted">
              {exercises.length} exercises - filter by muscle, equipment and difficulty, with instructions, alternatives
              and videos.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-semibold text-os-accent">Browse -&gt;</span>
      </Link>

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Signature programs</h2>
        <p className="mt-0.5 mb-3 text-[11px] text-os-muted">20 ready-made programs - filter by goal/level and view the weekly split.</p>
        <ProgramsPanel plans={programPlans} activeProgramId={coaching.goal?.activeProgram ?? null} />
      </section>

      {/* Cardio: GPS + manual */}
      <section id="cardio" className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-os-text">
              <HeartPulse className="h-4 w-4 text-os-accent" /> Cardio
            </h2>
            <p className="mt-0.5 mb-3 text-[11px] text-os-muted">
              Track an outdoor run, cycle or walk with GPS, or log a treadmill / indoor session manually. Calories are
              estimated from your logged body weight.
            </p>
          </div>
        </div>
        <CardioTracker weightKg={bodyWeightKg} />
      </section>

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">AI form-check</h2>
        <p className="mt-0.5 mb-3 text-[11px] text-os-muted">Upload an exercise photo (side angle) - AI gives alignment and safety tips.</p>
        <FormCheckPanel exercises={names} />
        {formChecks.length > 0 && (
          <div className="mt-4 border-t border-os-line pt-3">
            <p className="mb-2 text-[11px] font-semibold text-os-secondary uppercase tracking-wide">Your past form-checks</p>
            <ul className="space-y-2">
              {formChecks.map((f) => (
                <li key={f.id} className="rounded-lg border border-os-line bg-os-surface px-3 py-2.5 text-[11.5px]">
                  <span className="font-semibold text-os-text">{f.exercise}</span>
                  <span className="text-os-muted"> - {formatDateIST(f.createdAt.slice(0, 10))}</span>
                  {f.score != null && <span className="text-os-muted"> - score {f.score}/10</span>}
                  <span className="text-os-muted"> - {f.reviewed ? "reviewed by trainer" : "awaiting trainer review"}</span>
                  {f.fix.length > 0 && (
                    <p className="mt-1 text-os-secondary">Fix: {f.fix.join("; ")}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section id="log-set" className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Log a set</h2>
        <p className="mt-0.5 mb-3 text-[11px] text-os-muted">
          Pick an exercise, choose the set type, check your previous numbers, then log weight and reps. Working-set PRs,
          progressive-overload suggestions, rest timers and offline syncing run automatically. Warm-up sets never count
          as PRs.
        </p>
        <WorkoutLogPanel
          exercises={names}
          lastPerf={lastPerf}
          initialExercise={coaching.todayWorkout?.exercises[0]?.name}
        />
      </section>

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Plate calculator</h2>
        <p className="mt-0.5 mb-3 text-[11px] text-os-muted">
          Work out which plates to load per side for your target barbell weight.
        </p>
        <PlateCalculator />
      </section>

      <section className="rounded-2xl border border-os-line bg-os-surface">
        <div className="border-b border-os-line px-4 py-3">
          <h2 className="text-[13px] font-semibold text-os-text">Recent cardio</h2>
        </div>
        {cardio.length === 0 ? (
          <p className="px-4 py-6 text-center text-[11.5px] text-os-muted">No cardio sessions logged yet.</p>
        ) : (
          <div className="divide-y divide-os-line/70">
            {cardio.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[11.5px]">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="rounded-full border border-os-accent/25 bg-os-accent/10 px-2 py-0.5 text-[9.5px] font-semibold text-os-accent">
                    {CARDIO_LABELS[c.activity as CardioActivity] ?? c.activity}
                  </span>
                  <span className="min-w-0 truncate text-os-secondary">
                    <span className="font-semibold text-os-text">{c.distanceKm.toFixed(2)} km</span> -{" "}
                    {formatDuration(c.durationSec)} - {formatPace(c.activity, c.distanceKm, c.durationSec)}
                    {c.calories != null ? ` - ~${c.calories} kcal` : ""}
                    {c.hasRoute ? " - GPS" : ""}
                  </span>
                  <span className="shrink-0 text-[10.5px] text-os-muted">{formatDateIST(c.date)}</span>
                </div>
                <DeleteCardioButton sessionId={c.id} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-os-line bg-os-surface">
        <div className="border-b border-os-line px-4 py-3">
          <h2 className="text-[13px] font-semibold text-os-text">Recent sessions</h2>
        </div>
        {history.length === 0 ? (
          <p className="px-4 py-6 text-center text-[11.5px] text-os-muted">No sessions logged yet.</p>
        ) : (
          <div className="divide-y divide-os-line/70">
            {history.map((h) => (
              <div key={h.sessionId} className="px-4 py-3">
                <div className="flex items-center justify-between">
                  <p className="text-[12.5px] font-semibold text-os-text">{h.title}</p>
                  <p className="text-[10.5px] text-os-muted">{formatDateIST(h.date)}</p>
                </div>
                <div className="mt-1.5 space-y-1">
                  {h.sets.map((s) => {
                    const badge = SET_TYPE_BADGE[s.setType];
                    return (
                      <div key={s.id} className="flex items-center justify-between gap-2 text-[11px] text-os-secondary">
                        <span className="flex min-w-0 items-center gap-1.5">
                          {badge && (
                            <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          )}
                          <span className="truncate">
                            {s.exerciseName} - {Number(s.weightKg)}kg x {s.reps}
                            {s.isPr ? " - PR" : ""}
                          </span>
                        </span>
                        <DeleteSetButton setId={s.id} />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
