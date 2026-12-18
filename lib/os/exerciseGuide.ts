/**
 * Exercise library helpers (pure, safe to import in client or server code).
 * Used for stored-instruction backfill parity, fallbacks and alternative picks.
 */

export type ExerciseLike = {
  id: string;
  name: string;
  musclePrimary: string;
  muscleSecondary?: string | null;
  equipment?: string | null;
  difficulty?: string | null;
};

export function titleCase(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const MUSCLE_CUES: Record<string, string> = {
  chest:
    "Press or raise the weight in front of the chest with a controlled arc; keep the shoulder blades set back and down.",
  back: "Pull with the elbows (row) or drive them down to the hips (pulldown); keep the chest tall and avoid shrugging.",
  shoulders:
    "Press or raise the weight overhead with a neutral spine; keep the ribs down and move smoothly without swinging.",
  biceps:
    "Curl with the elbows pinned near the torso; lower under control and squeeze at the top without leaning back.",
  triceps: "Extend the elbows fully and lock out the arm; keep the upper arm still and lower under control.",
  legs: "Brace the core, keep the knees tracking over the toes and drive through the whole foot; control the lowering phase.",
  quads: "Squat or lunge with the chest up and knees tracking over the toes; drive up through the mid-foot.",
  hamstrings: "Hinge at the hips with a flat back and soft knees; feel the stretch at the back of the thigh.",
  glutes: "Hinge or bridge by squeezing the glutes at the top; keep the ribs down and avoid arching the lower back.",
  core: "Brace as if bracing for a punch, keep the lower back neutral and breathe steadily - never hold your breath.",
};

const EQUIPMENT_SETUP: Record<string, string> = {
  bodyweight: "Find a clear mat or floor space with room to move freely.",
  dumbbell: "Choose a pair of dumbbells you can control for all reps and set them at your sides.",
  gym: "Set up the machine or barbell with a safe load, adjust the seat or bench, and check the pins and collars.",
};

/** Deterministic setup + execution + tempo + breathing cues for an exercise. */
export function exerciseCues(musclePrimary: string, equipment?: string | null): string {
  const m = (musclePrimary || "").toLowerCase();
  const cue =
    MUSCLE_CUES[m] ??
    Object.entries(MUSCLE_CUES).find(([k]) => m.includes(k))?.[1] ??
    "Move the weight through a full, pain-free range with the trunk braced and the target muscle doing the work.";
  const e = (equipment || "gym").toLowerCase();
  const setup =
    EQUIPMENT_SETUP[e] ??
    "Set up with a safe load, check the equipment and make sure you have room to move freely.";
  return [
    `Setup: ${setup}`,
    `Execution: ${cue}`,
    "Tempo: lower for about 2 seconds and lift with control - stop 1-2 reps before technical failure.",
    "Breathing: exhale on the effort, inhale on the way back. Stop immediately if you feel sharp pain.",
  ].join("\n");
}

/**
 * Alternatives from the same exercise pool: same primary muscle, preferring
 * the same equipment (so substitutions work with what you have) and a similar
 * difficulty. The current exercise is always excluded.
 */
export function pickAlternatives<T extends ExerciseLike>(all: T[], current: T, limit = 3): T[] {
  const muscle = current.musclePrimary.toLowerCase();
  const equip = (current.equipment ?? "").toLowerCase();
  const level = (current.difficulty ?? "").toLowerCase();
  const scored = all
    .filter((e) => e.id !== current.id && e.musclePrimary.toLowerCase() === muscle)
    .map((e) => {
      let score = 0;
      if ((e.equipment ?? "").toLowerCase() === equip) score += 3;
      if ((e.difficulty ?? "").toLowerCase() === level) score += 2;
      if (e.muscleSecondary && current.muscleSecondary && e.muscleSecondary === current.muscleSecondary) score += 1;
      return { e, score };
    })
    .sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name));
  return scored.slice(0, Math.max(0, limit)).map((s) => s.e);
}
