/**
 * FREAK OS · Nutrition math (pure, rule-based — file 16 §2)
 * Deterministic rules only. AI never invents calorie numbers.
 */

export type Sex = "male" | "female";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "very" | "extra";
export type Goal = "fat_loss" | "fat_loss_aggressive" | "maintain" | "lean_gain" | "bulk" | "recomp";

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
};

export function bmr(sex: Sex, weightKg: number, heightCm: number, age: number, bodyFatPct?: number): number {
  if (bodyFatPct != null && bodyFatPct > 0 && bodyFatPct < 60) {
    const lbm = weightKg * (1 - bodyFatPct / 100);
    return Math.round(370 + 21.6 * lbm);
  }
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return Math.round(sex === "male" ? base + 5 : base - 161);
}

export function tdee(bmrValue: number, activity: ActivityLevel): number {
  return Math.round(bmrValue * ACTIVITY_FACTORS[activity]);
}

export type NutritionTargets = {
  bmr: number;
  tdee: number;
  targetCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
  waterL: number;
};

export function calculateTargets(input: {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
  activity: ActivityLevel;
  goal: Goal;
  bodyFatPct?: number;
}): NutritionTargets {
  const bmrVal = bmr(input.sex, input.weightKg, input.heightCm, input.age, input.bodyFatPct);
  const tdeeVal = tdee(bmrVal, input.activity);

  let adjustment = 0;
  if (input.goal === "fat_loss") adjustment = -450;
  if (input.goal === "fat_loss_aggressive") {
    adjustment = Math.max(-750, Math.round(-tdeeVal * 0.22));
  }
  if (input.goal === "lean_gain") adjustment = 300;
  if (input.goal === "bulk") adjustment = 450;

  // Safety floor: women >= 1200, men >= 1500; max loss <= 1% BW/week ordering
  const floor = input.sex === "female" ? 1200 : 1500;
  const target = Math.max(floor, tdeeVal + adjustment);

  const proteinPerKg =
    input.goal === "maintain" ? 1.6 : input.goal.startsWith("fat_loss") || input.goal === "recomp" ? 2.0 : 1.9;
  const proteinG = Math.round(proteinPerKg * input.weightKg);

  const proteinKcal = proteinG * 4;
  const fatG = Math.round((target * 0.27) / 9);
  const fatKcal = fatG * 9;
  const carbsG = Math.max(0, Math.round((target - proteinKcal - fatKcal) / 4));
  const fibreG = Math.round((target / 1000) * 14);
  const waterL = Math.round(((input.weightKg * 35) / 1000 + 0.4) * 10) / 10;

  return { bmr: bmrVal, tdee: tdeeVal, targetCalories: target, proteinG, carbsG, fatG, fibreG, waterL };
}

/* Free calculators (N2) ------------------------------------------------ */

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

export function bmiCategory(value: number): string {
  if (value < 18.5) return "Underweight";
  if (value < 25) return "Healthy";
  if (value < 30) return "Overweight";
  return "Obese";
}

/** Devine formula ideal body weight. */
export function idealWeight(sex: Sex, heightCm: number): number {
  const inchesOver5ft = Math.max(0, (heightCm - 152.4) / 2.54);
  const base = sex === "male" ? 50 : 45.5;
  return Math.round((base + 2.3 * inchesOver5ft) * 10) / 10;
}

/** US Navy body-fat estimate. */
export function bodyFatNavy(
  sex: Sex,
  heightCm: number,
  neckCm: number,
  waistCm: number,
  hipCm?: number
): number | null {
  const log10 = Math.log10;
  let result: number;
  if (sex === "male") {
    const term = log10(waistCm - neckCm);
    result = 495 / (1.0324 - 0.19077 * term + 0.15456 * log10(heightCm)) - 450;
  } else {
    if (!hipCm) return null;
    result =
      495 /
        (1.29579 -
          0.35004 * log10(waistCm + hipCm - neckCm) +
          0.221 * log10(heightCm)) -
      450;
  }
  if (!Number.isFinite(result) || result < 2 || result > 60) return null;
  return Math.round(result * 10) / 10;
}

/** Epley 1RM estimate. */
export function oneRm(weightKg: number, reps: number): number {
  if (reps <= 0) return 0;
  return Math.round(weightKg * (1 + reps / 30) * 2) / 2;
}

export function proteinNeed(weightKg: number, goal: Goal): number {
  const perKg =
    goal === "maintain" ? 1.6 : goal === "lean_gain" || goal === "bulk" ? 1.9 : 2.0;
  return Math.round(perKg * weightKg);
}

export function waterNeed(weightKg: number): number {
  return Math.round(((weightKg * 35) / 1000 + 0.4) * 10) / 10;
}

/** MET calories burned: kcal = MET × kg × hours. */
export function caloriesBurned(met: number, weightKg: number, hours: number): number {
  return Math.round(met * weightKg * hours);
}

/** Goal timeline: weeks to reach target at a safe weekly rate. */
export function goalWeeks(
  currentKg: number,
  targetKg: number,
  goal: Goal
): { weeks: number; weeklyRate: number } | null {
  const diff = Math.abs(currentKg - targetKg);
  if (diff === 0) return { weeks: 0, weeklyRate: 0 };
  const weeklyRate =
    goal === "lean_gain" || goal === "bulk"
      ? 0.35
      : goal === "fat_loss_aggressive"
        ? Math.min(0.9, currentKg * 0.01)
        : 0.55;
  const weeks = Math.ceil(diff / weeklyRate);
  return { weeks, weeklyRate: Math.round(weeklyRate * 100) / 100 };
}

export function goalDate(fromISO: string, weeks: number): string {
  const d = new Date(`${fromISO}T00:00:00`);
  d.setDate(d.getDate() + weeks * 7);
  return d.toISOString().slice(0, 10);
}

/**
 * Adaptive TDEE (N8): estimate true TDEE from intake vs weight trend,
 * smooth towards it, then nudge target by at most one step (±100–150).
 */
export function adaptiveTdee(input: {
  currentTarget: number;
  avgKcalIn: number;
  weightTrendKgPerWeek: number;
  goal: Goal;
  loggingPct: number;
}): { adjusted: boolean; calories: number; reason: string } {
  const { currentTarget, avgKcalIn, weightTrendKgPerWeek, goal, loggingPct } = input;
  if (loggingPct < 0.6) {
    return { adjusted: false, calories: currentTarget, reason: "Logging is too low — no adjustment made." };
  }

  // 7700 kcal ≈ 1 kg body weight
  const estimatedTdee = Math.round(avgKcalIn - (weightTrendKgPerWeek * 7700) / 7);
  const smoothed = Math.round(currentTarget * 0.7 + estimatedTdee * 0.3);

  const desiredRate =
    goal === "fat_loss" || goal === "fat_loss_aggressive"
      ? -0.55
      : goal === "lean_gain" || goal === "bulk"
        ? 0.3
        : 0;

  let calories = smoothed;
  if (goal === "fat_loss" || goal === "fat_loss_aggressive") {
    calories = smoothed - 450;
  } else if (goal === "lean_gain" || goal === "bulk") {
    calories = smoothed + 300;
  } else if (goal === "recomp") {
    calories = smoothed;
  }

  // Max one step per week from current target
  const diff = calories - currentTarget;
  const clamped = Math.max(-150, Math.min(150, diff));
  const next = Math.round(currentTarget + clamped);

  if (Math.abs(clamped) < 25) {
    return {
      adjusted: false,
      calories: currentTarget,
      reason: `Trend goal ke hisaab se chal raha hai (${weightTrendKgPerWeek.toFixed(2)} kg/week) — target same rakha.`,
    };
  }

  void desiredRate;
  return {
    adjusted: true,
    calories: next,
    reason: `Avg intake ${avgKcalIn} kcal, trend ${weightTrendKgPerWeek.toFixed(2)} kg/week → target ${currentTarget} se ${next} kcal adjust kiya.`,
  };
}
