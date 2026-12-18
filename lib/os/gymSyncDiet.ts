/**
 * Gym-synced diet (pure, client-safe).
 * Daily macros move with the training day: carbs and calories rise on hard
 * training days (most on leg day) and come down on rest days. Protein stays
 * stable so muscle retention is protected.
 */

export type DayKind = "legs" | "push" | "pull" | "upper" | "full" | "cardio" | "rest" | "unknown";

export type MacroTargets = {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

export type GymSyncAdjustment = {
  base: MacroTargets;
  targets: MacroTargets;
  kind: DayKind;
  dayLabel: string;
  deltaKcal: number;
  deltaCarbs: number;
  note: string;
};

const KINDS: Record<Exclude<DayKind, "unknown">, { label: string; kcal: number; carbs: number; note: string }> = {
  legs: {
    label: "Leg day",
    kcal: 250,
    carbs: 55,
    note: "Big legs session: extra carbs fuel your squats and speed up glycogen refill.",
  },
  full: {
    label: "Full body day",
    kcal: 200,
    carbs: 45,
    note: "Full-body training: a carb bump keeps your energy high through the whole session.",
  },
  push: {
    label: "Push day",
    kcal: 150,
    carbs: 35,
    note: "Push day: extra carbs support pressing volume and recovery.",
  },
  pull: {
    label: "Pull day",
    kcal: 150,
    carbs: 35,
    note: "Pull day: extra carbs support back and biceps volume.",
  },
  upper: {
    label: "Upper body day",
    kcal: 150,
    carbs: 35,
    note: "Upper-body training: a moderate carb bump helps you stay strong to the last set.",
  },
  cardio: {
    label: "Cardio day",
    kcal: 80,
    carbs: 18,
    note: "Cardio day: a small carb top-up covers the extra energy cost.",
  },
  rest: {
    label: "Rest day",
    kcal: -120,
    carbs: -30,
    note: "Rest day: fewer carbs and slightly fewer calories; keep protein and veggies high.",
  },
};

const FLOOR_KCAL = 1200;
const FLOOR_CARBS = 60;

/** Decide what kind of training day it is from logged/planned muscle groups. */
export function detectWorkoutKind(input: {
  hasWorkout: boolean;
  muscleGroups?: string[] | null;
  title?: string | null;
  cardioKm?: number | null;
}): DayKind {
  const { hasWorkout, muscleGroups, title } = input;
  const t = (title ?? "").toLowerCase();
  const groups = new Set((muscleGroups ?? []).map((g) => g.toLowerCase()));
  const cardio = Number(input.cardioKm ?? 0);

  if (!hasWorkout) {
    return cardio > 0 ? "cardio" : "rest";
  }
  if (/leg/.test(t) || groups.has("legs") || groups.has("quads") || groups.has("hamstrings") || groups.has("glutes")) {
    return "legs";
  }
  if (/full/.test(t)) return "full";
  if (/upper/.test(t)) return "upper";
  if (/push|chest|shoulder|tricep/.test(t) || groups.has("chest") || groups.has("shoulders") || groups.has("triceps")) {
    return "push";
  }
  if (/pull|back|bicep/.test(t) || groups.has("back") || groups.has("biceps")) return "pull";
  if (groups.size === 0) return cardio > 0 ? "cardio" : "full";
  return "full";
}

export function gymSyncTargets(base: MacroTargets, kind: DayKind): GymSyncAdjustment {
  const b: MacroTargets = {
    calories: Math.max(FLOOR_KCAL, Math.round(base.calories || 0)),
    proteinG: Math.max(0, Math.round(base.proteinG || 0)),
    carbsG: Math.max(0, Math.round(base.carbsG || 0)),
    fatG: Math.max(0, Math.round(base.fatG || 0)),
  };
  if (kind === "unknown" || b.calories === 0) {
    return { base: b, targets: b, kind, dayLabel: "Training day", deltaKcal: 0, deltaCarbs: 0, note: "Log or plan a workout and your macros sync automatically." };
  }
  const rule = KINDS[kind];
  const calories = Math.max(FLOOR_KCAL, b.calories + rule.kcal);
  const carbs = Math.max(FLOOR_CARBS, b.carbsG + rule.carbs);
  const deltaKcal = calories - b.calories;
  const deltaCarbs = carbs - b.carbsG;
  return {
    base: b,
    targets: { calories, proteinG: b.proteinG, carbsG: carbs, fatG: b.fatG },
    kind,
    dayLabel: rule.label,
    deltaKcal,
    deltaCarbs,
    note: rule.note,
  };
}

/** Human labels for every day kind, for legends and badges. */
export const DAY_KIND_LABEL: Record<DayKind, string> = {
  legs: "Leg day",
  push: "Push day",
  pull: "Pull day",
  upper: "Upper body day",
  full: "Full body day",
  cardio: "Cardio day",
  rest: "Rest day",
  unknown: "Training day",
};
