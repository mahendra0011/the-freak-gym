import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, PlayCircle } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { listExercises } from "@/lib/os/coaching";
import {
  exerciseCues,
  pickAlternatives,
  titleCase,
  type ExerciseLike,
} from "@/lib/os/exerciseGuide";
import JoinGymCard from "@/components/os/member/JoinGymCard";

export const metadata: Metadata = { title: "Exercise Library" };

const SELECT =
  "h-9 w-full rounded-xl border border-os-line bg-os-inset px-2.5 text-[12px] text-os-text outline-none focus:border-os-accent/50";

export default async function ExerciseLibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Exercise Library</h1>
        <JoinGymCard />
      </div>
    );
  }
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Exercise Library</h1>
        <p className="text-[12px] text-os-muted">Join the gym first.</p>
        <JoinGymCard />
      </div>
    );
  }

  const sp = await searchParams;
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = pick(sp.q).trim().toLowerCase();
  const muscle = pick(sp.muscle).trim().toLowerCase();
  const equipment = pick(sp.equipment).trim().toLowerCase();
  const difficulty = pick(sp.difficulty).trim().toLowerCase();

  const all = await listExercises(user.gymId);
  const muscles = Array.from(new Set(all.map((e) => e.musclePrimary).filter(Boolean))).sort();
  const equipments = Array.from(new Set(all.map((e) => e.equipment).filter(Boolean))).sort();

  const filtered = all.filter((e) => {
    if (q && !e.name.toLowerCase().includes(q)) return false;
    if (muscle && e.musclePrimary.toLowerCase() !== muscle) return false;
    if (equipment && (e.equipment ?? "").toLowerCase() !== equipment) return false;
    if (difficulty && (e.difficulty ?? "").toLowerCase() !== difficulty) return false;
    return true;
  });
  const shown = filtered.slice(0, 80);

  // Alternatives are computed from the full library pool so a filtered view
  // still shows sensible same-muscle substitutes.
  const pool: ExerciseLike[] = all.map((e) => ({
    id: e.id,
    name: e.name,
    musclePrimary: e.musclePrimary,
    muscleSecondary: e.muscleSecondary ?? null,
    equipment: e.equipment ?? null,
    difficulty: e.difficulty ?? null,
  }));
  const altsById = new Map<string, ExerciseLike[]>();
  for (const e of shown) altsById.set(e.id, pickAlternatives(pool, pool.find((p) => p.id === e.id)!, 3));

  return (
    <div className="space-y-4">
      <div>
        <Link href="/member/workout" className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-os-accent hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to workout
        </Link>
        <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-os-muted">Training</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Exercise Library</h1>
        <p className="mt-1 text-[12px] text-os-muted">
          {all.length} exercises with instructions, alternatives and video links - filter by muscle, equipment and difficulty.
        </p>
      </div>

      <form className="grid gap-2 rounded-2xl border border-os-line bg-os-surface p-4 sm:grid-cols-5">
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-os-muted">Search</span>
          <input name="q" defaultValue={pick(sp.q)} placeholder="Bench press, squat, plank..." className={SELECT} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-os-muted">Muscle</span>
          <select name="muscle" defaultValue={muscle} className={SELECT}>
            <option value="">All muscles</option>
            {muscles.map((m) => (
              <option key={m} value={m}>{titleCase(m)}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-os-muted">Equipment</span>
          <select name="equipment" defaultValue={equipment} className={SELECT}>
            <option value="">Any equipment</option>
            {equipments.map((eq) => (
              <option key={eq} value={eq}>{titleCase(eq)}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-os-muted">Difficulty</span>
          <select name="difficulty" defaultValue={difficulty} className={SELECT}>
            <option value="">Any level</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </label>
        <div className="flex items-end gap-2 sm:col-span-5">
          <button type="submit" className="os-btn os-btn-primary os-btn-sm">Apply filters</button>
          <Link href="/member/workout/library" className="text-[11.5px] font-semibold text-os-muted hover:text-os-text">
            Reset
          </Link>
          <span className="ml-auto text-[11px] text-os-muted">
            {filtered.length} match{filtered.length === 1 ? "" : "es"}
          </span>
        </div>
      </form>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-os-line bg-os-surface px-5 py-10 text-center">
          <p className="text-[12.5px] font-semibold text-os-text">No exercise matches these filters</p>
          <p className="mt-1 text-[11.5px] text-os-muted">Try a different muscle or reset the filters.</p>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {shown.map((e) => {
            const howTo = e.instructions?.trim() || exerciseCues(e.musclePrimary, e.equipment);
            const video =
              e.videoUrl?.trim() ||
              `https://www.youtube.com/results?search_query=${encodeURIComponent(`${e.name} exercise form`)}`;
            const alts = altsById.get(e.id) ?? [];
            return (
              <div key={e.id} className="rounded-2xl border border-os-line bg-os-surface p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[12.5px] font-semibold text-os-text">{e.name}</p>
                  <span className="shrink-0 rounded-full border border-os-line bg-os-raised px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-os-muted">
                    {e.difficulty || "beginner"}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  <span className="rounded-full border border-os-accent/25 bg-os-accent/10 px-2 py-0.5 text-[9.5px] font-semibold capitalize text-os-accent">
                    {titleCase(e.musclePrimary)}
                  </span>
                  {e.muscleSecondary && (
                    <span className="rounded-full border border-os-line bg-os-raised px-2 py-0.5 text-[9.5px] capitalize text-os-muted">
                      {titleCase(e.muscleSecondary)}
                    </span>
                  )}
                  <span className="rounded-full border border-os-line bg-os-raised px-2 py-0.5 text-[9.5px] capitalize text-os-muted">
                    {titleCase(e.equipment || "gym")}
                  </span>
                </div>
                <details className="mt-2" open={shown.length <= 6}>
                  <summary className="cursor-pointer text-[11px] font-semibold text-os-accent">How to do it</summary>
                  <p className="mt-1.5 whitespace-pre-line text-[11px] leading-relaxed text-os-secondary">{howTo}</p>
                </details>
                {alts.length > 0 && (
                  <div className="mt-2.5 border-t border-os-line/70 pt-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-os-muted">Alternatives</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {alts.map((a) => (
                        <Link
                          key={a.id}
                          href={`/member/workout/library?q=${encodeURIComponent(a.name)}`}
                          title={`${titleCase(a.equipment || "gym")} - ${a.difficulty || "beginner"}`}
                          className="rounded-full border border-os-line bg-os-raised px-2 py-0.5 text-[10px] text-os-secondary transition hover:border-os-accent/40 hover:text-os-text"
                        >
                          {a.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
                <a
                  href={video}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-os-accent hover:underline"
                >
                  <PlayCircle className="h-3.5 w-3.5" /> {e.videoUrl?.trim() ? "Watch demo video" : "Find a video demo"}
                </a>
              </div>
            );
          })}
        </div>
      )}
      {filtered.length > shown.length && (
        <p className="text-center text-[11px] text-os-muted">
          Showing the first {shown.length} of {filtered.length} matches - narrow the filters to see more.
        </p>
      )}
    </div>
  );
}
