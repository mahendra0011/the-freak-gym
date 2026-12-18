/**
 * FREAK OS · Nutrition math (pure, rule-based — file 16 §2)
 * Deterministic rules only. AI never invents calorie numbers.
 */

export type Sex = "male" | "female";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "very" | "extra";
export type Goal =
  | "fat_loss"
  | "fat_loss_aggressive"
  | "maintain"
  | "lean_gain"
  | "bulk"
  | "recomp"
  | "endurance";

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
};

/** Unrounded Mifflin-St Jeor (or Katch-McArdle when body-fat % is known). */
export function bmrRaw(
  sex: Sex,
  weightKg: number,
  heightCm: number,
  age: number,
  bodyFatPct?: number
): { value: number; method: "katch_mcardle" | "mifflin_st_jeor" } {
  if (bodyFatPct != null && bodyFatPct > 0 && bodyFatPct < 60) {
    const lbm = weightKg * (1 - bodyFatPct / 100);
    return { value: 370 + 21.6 * lbm, method: "katch_mcardle" };
  }
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return { value: sex === "male" ? base + 5 : base - 161, method: "mifflin_st_jeor" };
}

export function bmr(sex: Sex, weightKg: number, heightCm: number, age: number, bodyFatPct?: number): number {
  return Math.round(bmrRaw(sex, weightKg, heightCm, age, bodyFatPct).value);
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
  method: "katch_mcardle" | "mifflin_st_jeor";
  goalAdjustment: number;
  warnings: string[];
};

/** Goal adjustments from the calorie-calculator spec (kcal/day). */
const GOAL_ADJUSTMENTS: Record<Exclude<Goal, "fat_loss_aggressive">, number> = {
  fat_loss: -500,
  maintain: 0,
  lean_gain: 300,
  bulk: 450,
  recomp: 0,
  endurance: 0,
};

/** Protein (g/kg) and fat share of calories per goal (within spec ranges). */
const GOAL_MACROS: Record<Goal, { proteinPerKg: number; fatPct: number }> = {
  fat_loss: { proteinPerKg: 2.0, fatPct: 0.27 },
  fat_loss_aggressive: { proteinPerKg: 2.2, fatPct: 0.25 },
  maintain: { proteinPerKg: 1.6, fatPct: 0.27 },
  lean_gain: { proteinPerKg: 1.9, fatPct: 0.23 },
  bulk: { proteinPerKg: 1.9, fatPct: 0.23 },
  recomp: { proteinPerKg: 2.0, fatPct: 0.25 },
  endurance: { proteinPerKg: 1.4, fatPct: 0.22 },
};

export function calculateTargets(input: {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
  activity: ActivityLevel;
  goal: Goal;
  bodyFatPct?: number;
  /** Free-text medical flags; drives safety warnings (never a diagnosis). */
  conditions?: string;
}): NutritionTargets {
  const rawBmr = bmrRaw(input.sex, input.weightKg, input.heightCm, input.age, input.bodyFatPct);
  const tdeeRaw = rawBmr.value * ACTIVITY_FACTORS[input.activity];
  const bmrVal = Math.round(rawBmr.value);
  const tdeeVal = Math.round(tdeeRaw);

  // Aggressive loss: up to 25% deficit, capped at 750 kcal/day.
  const adjustment =
    input.goal === "fat_loss_aggressive"
      ? -Math.min(750, Math.round(tdeeRaw * 0.25))
      : GOAL_ADJUSTMENTS[input.goal];

  // Safety floor: women >= 1200, men >= 1500.
  const floor = input.sex === "female" ? 1200 : 1500;
  const floorApplied = tdeeRaw + adjustment < floor;
  const target = Math.max(floor, Math.round(tdeeRaw + adjustment));

  const macro = GOAL_MACROS[input.goal];
  const proteinG = Math.round(macro.proteinPerKg * input.weightKg);
  const fatG = Math.round((target * macro.fatPct) / 9);
  let carbsG = Math.max(0, Math.round((target - proteinG * 4 - fatG * 9) / 4));
  // Keep macros within a couple of kcal of the target after rounding.
  const residual = target - (proteinG * 4 + fatG * 9 + carbsG * 4);
  if (residual > 1) carbsG += 1;
  else if (residual < -2 && carbsG > 0) carbsG -= 1;
  const fibreG = Math.round((target / 1000) * 14);
  const waterL = Math.round(((input.weightKg * 35) / 1000 + 0.4) * 10) / 10;

  const warnings: string[] = [];
  const conditionText = (input.conditions ?? "").toLowerCase();
  if (input.age < 18) {
    warnings.push(
      "Under-18: calorie targets here are general estimates. Use a smaller deficit or maintenance and get a parent/doctor/coach involved."
    );
  }
  if (input.sex === "female" && /pregnan|breastfeed|breast-feed|lactat/.test(conditionText)) {
    warnings.push(
      "Pregnant or breastfeeding: do not use a calorie deficit without medical supervision. This calculator is not medical advice."
    );
  }
  if (/diabet|pcos|thyroid|hypertension|high bp|kidney|heart|liver|eating|anorex|bulim/.test(conditionText)) {
    warnings.push(
      "You listed a medical condition: get doctor clearance before changing calories, and ask your coach to review your plan."
    );
  }
  if (input.goal === "fat_loss_aggressive") {
    warnings.push(
      "Aggressive fat loss is a short-term option only. Never go below the safety floor and stop if you feel fatigued or unwell."
    );
  }
  if (floorApplied) {
    warnings.push(
      `Requested deficit was larger than safe, so the target was raised to the ${floor} kcal safety floor.`
    );
  }

  return {
    bmr: bmrVal,
    tdee: tdeeVal,
    targetCalories: target,
    proteinG,
    carbsG,
    fatG,
    fibreG,
    waterL,
    method: rawBmr.method,
    goalAdjustment: adjustment,
    warnings,
  };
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
  return Math.round(GOAL_MACROS[goal].proteinPerKg * weightKg);
}

/** Deurenberg body-fat estimate from BMI (when tape measurements are unavailable). */
export function bodyFatBmi(sex: Sex, age: number, weightKg: number, heightCm: number): number | null {
  if (!(weightKg > 0) || !(heightCm > 0) || !(age > 0)) return null;
  const value = 1.2 * bmi(weightKg, heightCm) + 0.23 * age - 10.8 * (sex === "male" ? 1 : 0) - 5.4;
  if (!Number.isFinite(value) || value < 2 || value > 60) return null;
  return Math.round(value * 10) / 10;
}

/** Max-heart-rate training zones (220 − age), bpm bounds. */
export function hrZones(age: number): { label: string; range: string; low: number; high: number }[] {
  const maxHr = Math.max(100, 220 - age);
  return [
    { label: "Recovery", range: "50–60%", low: Math.round(maxHr * 0.5), high: Math.round(maxHr * 0.6) },
    { label: "Fat burn", range: "60–70%", low: Math.round(maxHr * 0.6), high: Math.round(maxHr * 0.7) },
    { label: "Cardio", range: "70–80%", low: Math.round(maxHr * 0.7), high: Math.round(maxHr * 0.8) },
    { label: "Peak", range: "80–90%", low: Math.round(maxHr * 0.8), high: Math.round(maxHr * 0.9) },
  ];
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
      reason: `Trend is on track with the goal (${weightTrendKgPerWeek.toFixed(2)} kg/week) — target kept the same.`,
    };
  }

  void desiredRate;
  return {
    adjusted: true,
    calories: next,
    reason: `Avg intake ${avgKcalIn} kcal, trend ${weightTrendKgPerWeek.toFixed(2)} kg/week → target adjusted from ${currentTarget} to ${next} kcal.`,
  };
}
