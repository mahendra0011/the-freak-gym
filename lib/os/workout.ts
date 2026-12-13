/**
 * Workout generation + recovery heuristics (pure, file 16 §6).
 * W3: split by days/week + equipment filter. W7: fatigue/recovery model.
 */

export type SeedExercise = {
  name: string;
  musclePrimary: string;
  muscleSecondary?: string;
  equipment: string;
  difficulty: string;
};

export type WorkoutDay = { title: string; muscles: string[]; exercises: SeedExercise[] };

const SPLITS: Record<number, { title: string; muscles: string[] }[]> = {
  2: [
    { title: "Full Body A", muscles: ["chest", "back", "legs"] },
    { title: "Full Body B", muscles: ["shoulders", "legs", "core"] },
  ],
  3: [
    { title: "Push", muscles: ["chest", "shoulders", "triceps"] },
    { title: "Pull", muscles: ["back", "biceps"] },
    { title: "Legs", muscles: ["legs", "core"] },
  ],
  4: [
    { title: "Upper A", muscles: ["chest", "back"] },
    { title: "Lower A", muscles: ["legs"] },
    { title: "Upper B", muscles: ["shoulders", "biceps", "triceps"] },
    { title: "Lower B + Core", muscles: ["legs", "core"] },
  ],
  5: [
    { title: "Chest + Triceps", muscles: ["chest", "triceps"] },
    { title: "Back + Biceps", muscles: ["back", "biceps"] },
    { title: "Legs", muscles: ["legs"] },
    { title: "Shoulders + Core", muscles: ["shoulders", "core"] },
    { title: "Full Body / Weak Point", muscles: ["chest", "back", "legs", "biceps", "triceps"] },
  ],
  6: [
    { title: "Push", muscles: ["chest", "shoulders", "triceps"] },
    { title: "Pull", muscles: ["back", "biceps"] },
    { title: "Legs", muscles: ["legs"] },
    { title: "Push 2", muscles: ["chest", "shoulders"] },
    { title: "Pull 2", muscles: ["back", "biceps"] },
    { title: "Arms + Core", muscles: ["biceps", "triceps", "core"] },
  ],
};

export function generateWorkoutPlan(
  daysPerWeek: number,
  equipment: string,
  pool: SeedExercise[],
  perMuscle = 3
): WorkoutDay[] {
  const days = Math.min(6, Math.max(2, daysPerWeek));
  const split = SPLITS[days] ?? SPLITS[4];
  const usable = pool.filter(
    (e) => equipment === "gym" || e.equipment === equipment || e.equipment === "bodyweight" || e.equipment === "dumbbell"
  );

  return split.map((d) => {
    const exercises: SeedExercise[] = [];
    for (const muscle of d.muscles) {
      const inMuscle = usable.filter((e) => e.musclePrimary === muscle);
      exercises.push(...inMuscle.slice(0, perMuscle));
    }
    return { title: d.title, muscles: d.muscles, exercises: exercises.slice(0, 8) };
  });
}

export type LoggedSet = {
  exerciseName: string;
  musclePrimary: string;
  muscleSecondary?: string | null;
  weightKg: number;
  reps: number;
  rpe: number | null;
  hoursAgo: number;
};

const LARGE = new Set(["legs", "back", "chest"]);
const RECOVERY_HOURS: Record<string, number> = { default: 60 };

export function recoveryWindowHours(muscle: string): number {
  if (LARGE.has(muscle)) return 72;
  return RECOVERY_HOURS.default;
}

/** Fatigue per muscle from recent sets → recovered % (heuristic, tunable). */
export function muscleRecovery(sets: LoggedSet[]): { muscle: string; recoveredPct: number; fatigue: number }[] {
  const fatigueByMuscle = new Map<string, number>();

  for (const s of sets) {
    const rpeFactor = (s.rpe ?? 7) / 10;
    const base = s.reps * (0.4 + rpeFactor) * (1 + Math.min(2, s.weightKg / 60));
    fatigueByMuscle.set(s.musclePrimary, (fatigueByMuscle.get(s.musclePrimary) ?? 0) + base);
    if (s.muscleSecondary) {
      fatigueByMuscle.set(
        s.muscleSecondary,
        (fatigueByMuscle.get(s.muscleSecondary) ?? 0) + base * 0.5
      );
    }
  }

  const all = ["chest", "back", "legs", "shoulders", "biceps", "triceps", "core"];
  return all.map((muscle) => {
    const window = recoveryWindowHours(muscle);
    const recent = sets
      .filter((s) => s.musclePrimary === muscle || s.muscleSecondary === muscle)
      .reduce((sum, s) => {
        const recoveredFraction = Math.min(1, s.hoursAgo / window);
        const rpeFactor = (s.rpe ?? 7) / 10;
        const base = s.reps * (0.4 + rpeFactor) * (1 + Math.min(2, s.weightKg / 60));
        const weight = s.musclePrimary === muscle ? 1 : 0.5;
        return sum + base * weight * (1 - recoveredFraction);
      }, 0);
    const capacity = 220;
    const recoveredPct = Math.max(0, Math.min(100, Math.round(100 - (recent / capacity) * 100)));
    return { muscle, recoveredPct, fatigue: Math.round(recent * 10) / 10 };
  });
}

export function readinessScore(input: {
  sleepHours?: number | null;
  soreness1to10?: number | null;
  avgRecoveryPct: number;
}): number {
  let score = input.avgRecoveryPct * 0.6;
  if (input.sleepHours != null) score += Math.min(25, (input.sleepHours / 8) * 25);
  else score += 15;
  if (input.soreness1to10 != null) score += Math.max(0, 15 - input.soreness1to10 * 1.5);
  else score += 9;
  return Math.max(5, Math.min(100, Math.round(score)));
}
