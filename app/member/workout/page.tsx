import type { Metadata } from "next";
import { Activity, Flame, Trophy } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { getCoaching, listExercises, listWorkoutHistory } from "@/lib/os/coaching";
import WorkoutLogPanel from "@/components/os/member/WorkoutLogPanel";
import ProgramsPanel, { type SerializedProgramDay } from "@/components/os/member/ProgramsPanel";
import FormCheckPanel from "@/components/os/member/FormCheckPanel";
import { generateWorkoutPlan, SIGNATURE_PROGRAMS } from "@/lib/os/workout";
import { listFormCheckSubmissions } from "@/lib/os/form-checks";
import { DeleteSetButton } from "@/components/os/member/DeleteButtons";
import JoinGymCard from "@/components/os/member/JoinGymCard";
import { formatDateIST } from "@/lib/os/format";

export const metadata: Metadata = { title: "Workout" };

export default async function MemberWorkoutPage() {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return <div className="space-y-4"><h1 className="text-2xl font-semibold text-os-text">Workout</h1><JoinGymCard /></div>;
  }
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return <div className="space-y-4"><h1 className="text-2xl font-semibold text-os-text">Workout</h1><p className="text-[12px] text-os-muted">Join the gym first.</p><JoinGymCard /></div>;
  }

  const [coaching, history, exercises, formChecks] = await Promise.all([
    getCoaching(user.gymId, memberId),
    listWorkoutHistory(user.gymId, memberId, 8),
    listExercises(user.gymId),
    listFormCheckSubmissions(user.gymId, { memberId, limit: 8 }).catch(() => []),
  ]);

  const names = exercises.map((e) => e.name);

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
  const recovery = coaching.recovery;
  const weakest = [...recovery].sort((a, b) => a.recoveredPct - b.recoveredPct)[0];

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
            {coaching.goal?.experience ?? "beginner"} · {coaching.goal?.equipment ?? "gym"} ·{" "}
            {coaching.goal?.daysPerWeek ?? 4} days/week
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-os-muted">
            <Activity className="h-3.5 w-3.5 text-os-accent" /> Readiness
          </div>
          <p className="mt-2 text-[22px] font-semibold text-os-text tabular-nums">
            {coaching.readiness != null ? `${coaching.readiness}%` : "—"}
          </p>
          <p className="mt-1 text-[11px] text-os-muted">
            {weakest ? `${weakest.muscle} recovery ${weakest.recoveredPct}%` : "Log sets to see recovery"}
          </p>
        </div>
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-os-muted">
            <Flame className="h-3.5 w-3.5 text-os-warning" /> Today’s split
          </div>
          <p className="mt-2 text-[15px] font-semibold text-os-text">{coaching.todayWorkout?.title ?? "Rest day"}</p>
          <p className="mt-1 text-[11px] text-os-muted">{coaching.todayWorkout?.exercises.length ?? 0} exercises</p>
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
          <h2 className="text-[13px] font-semibold text-os-text">{coaching.todayWorkout.title}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {coaching.todayWorkout.exercises.map((e) => (
              <span key={e.name} className="rounded-full border border-os-line bg-os-raised px-2.5 py-1 text-[10.5px] text-os-secondary">
                {e.name}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Signature programs</h2>
        <p className="mt-0.5 mb-3 text-[11px] text-os-muted">20 ready-made programs — filter by goal/level and view the weekly split.</p>
        <ProgramsPanel plans={programPlans} activeProgramId={coaching.goal?.activeProgram ?? null} />
      </section>

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">AI form-check</h2>
        <p className="mt-0.5 mb-3 text-[11px] text-os-muted">Upload an exercise photo (side angle) — AI gives alignment and safety tips.</p>
        <FormCheckPanel exercises={names} />
        {formChecks.length > 0 && (
          <div className="mt-4 border-t border-os-line pt-3">
            <p className="mb-2 text-[11px] font-semibold text-os-secondary uppercase tracking-wide">Your past form-checks</p>
            <ul className="space-y-2">
              {formChecks.map((f) => (
                <li key={f.id} className="rounded-lg border border-os-line bg-os-surface px-3 py-2.5 text-[11.5px]">
                  <span className="font-semibold text-os-text">{f.exercise}</span>
                  <span className="text-os-muted"> · {formatDateIST(f.createdAt.slice(0, 10))}</span>
                  {f.score != null && <span className="text-os-muted"> · score {f.score}/10</span>}
                  <span className="text-os-muted"> · {f.reviewed ? "reviewed by trainer" : "awaiting trainer review"}</span>
                  {f.fix.length > 0 && (
                    <p className="mt-1 text-os-secondary">Fix: {f.fix.join("; ")}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Log a set</h2>
        <p className="mt-0.5 mb-3 text-[11px] text-os-muted">
          Enter weight/reps — PRs and progressive-overload suggestions come automatically.
        </p>
        <WorkoutLogPanel exercises={names} />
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
                  {h.sets.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 text-[11px] text-os-secondary">
                      <span>
                        {s.exerciseName} · {Number(s.weightKg)}kg × {s.reps}
                        {s.isPr ? " · PR" : ""}
                      </span>
                      <DeleteSetButton setId={s.id} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
