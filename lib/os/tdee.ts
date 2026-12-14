/**
 * Adaptive TDEE (deterministic, no LLM).
 *
 * Estimates real maintenance calories from observed intake + weight trend:
 *   energy balance → TDEE = avgIntake − (ΔweightKg × 7700 / spanDays)
 *
 * Safety is enforced here, not in the UI: calorie floors (1200 F / 1500 M),
 * a sane maintenance range, and a capped adjustment from the current target.
 */

export type WeightPoint = { date: string; weightKg: number };
export type IntakeDay = { date: string; kcal: number };

export type AdaptiveTdeeInput = {
  weights: WeightPoint[];
  intake: IntakeDay[];
  /** Look-back window in days (default 21). */
  days?: number;
  sex?: "male" | "female" | null;
  goal?: string | null;
  currentTarget?: number | null;
};

export type AdaptiveTdeeResult = {
  status: "ok" | "insufficient";
  maintenanceKcal: number | null;
  avgIntake: number | null;
  weightDeltaKg: number | null;
  spanDays: number;
  loggedDays: number;
  confidence: "low" | "medium" | "high";
  recommendedKcal: number | null;
  floorKcal: number;
  goalAdjustment: number;
  reason: string;
};

export const KCAL_PER_KG = 7700;
export const MIN_CALORIES_FEMALE = 1200;
export const MIN_CALORIES_MALE = 1500;
export const MAX_CALORIES = 4500;
/** Never move the target by more than ±15% in one adaptive step. */
export const MAX_ADJUST_PCT = 0.15;

export function calorieFloor(sex?: string | null): number {
  return sex === "male" ? MIN_CALORIES_MALE : MIN_CALORIES_FEMALE;
}

function addDaysISO(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function dayDiff(a: string, b: string): number {
  return Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86400000
  );
}

function avg(nums: number[]): number {
  return nums.reduce((s, n) => s + n, 0) / Math.max(1, nums.length);
}

export function goalCalorieAdjustment(goal?: string | null): number {
  switch ((goal ?? "").toLowerCase()) {
    case "fat_loss":
      return -400;
    case "fat_loss_aggressive":
      return -550;
    case "lean_gain":
      return 250;
    case "bulk":
      return 350;
    case "recomp":
      return -100;
    case "maintain":
    default:
      return 0;
  }
}

export function adaptiveTdee(input: AdaptiveTdeeInput): AdaptiveTdeeResult {
  const windowDays = Math.max(7, Math.min(60, input.days ?? 21));
  const floor = calorieFloor(input.sex);
  const adjust = goalCalorieAdjustment(input.goal);

  const base: AdaptiveTdeeResult = {
    status: "insufficient",
    maintenanceKcal: null,
    avgIntake: null,
    weightDeltaKg: null,
    spanDays: 0,
    loggedDays: 0,
    confidence: "low",
    recommendedKcal: null,
    floorKcal: floor,
    goalAdjustment: adjust,
    reason: "Aur data chahiye — kam se kam 7 din ka weight + food log.",
  };

  // Reference "today" = latest date seen in either series so it works for demo data too.
  const dates = [
    ...input.weights.map((w) => w.date),
    ...input.intake.map((d) => d.date),
  ].filter(Boolean);
  if (dates.length === 0) return base;
  const latest = dates.reduce((a, b) => (a > b ? a : b));
  const since = addDaysISO(latest, -windowDays);

  const weights = input.weights
    .filter((w) => w.date >= since && w.date <= latest && Number.isFinite(w.weightKg) && w.weightKg > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const intake = input.intake
    .filter((d) => d.date >= since && d.date <= latest && d.kcal > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  const loggedDays = intake.length;
  const avgIntake = loggedDays > 0 ? Math.round(avg(intake.map((d) => d.kcal))) : null;

  if (weights.length < 2) {
    return { ...base, loggedDays, avgIntake, reason: "Weight kam se kam 2 baar log karo (7+ din ke gap pe)." };
  }
  const firstDate = weights[0].date;
  const lastDate = weights[weights.length - 1].date;
  const spanDays = dayDiff(firstDate, lastDate);
  if (spanDays < 7) {
    return { ...base, loggedDays, avgIntake, spanDays, reason: "Weight trend ke liye 7 din se zyada gap chahiye." };
  }
  if (loggedDays < 5) {
    return { ...base, loggedDays, avgIntake, spanDays, reason: `Food log kam hai (${loggedDays} din). 5+ din log karo.` };
  }
  if (avgIntake == null || avgIntake < 800) {
    return { ...base, loggedDays, avgIntake, spanDays, reason: "Food log bahut kam calories dikha raha hai — incomplete logging." };
  }

  // Smooth endpoints: average of first/last up to 3 weigh-ins.
  const firstAvg = avg(weights.slice(0, 3).map((w) => w.weightKg));
  const lastAvg = avg(weights.slice(-3).map((w) => w.weightKg));
  const weightDeltaKg = Math.round((lastAvg - firstAvg) * 10) / 10;

  const rawMaintenance = avgIntake - (weightDeltaKg * KCAL_PER_KG) / spanDays;
  // Guard against noisy outliers: maintenance must stay in a plausible human range.
  const maintenanceKcal = Math.round(Math.min(5000, Math.max(floor, rawMaintenance)));

  const recommendedRaw = maintenanceKcal + adjust;
  let recommendedKcal = Math.round(recommendedRaw / 25) * 25;
  // Cap adjustment from the current target so one noisy reading doesn't swing it wildly.
  if (input.currentTarget && input.currentTarget > 0) {
    const cap = input.currentTarget * MAX_ADJUST_PCT;
    recommendedKcal = Math.round(
      Math.min(input.currentTarget + cap, Math.max(input.currentTarget - cap, recommendedKcal)) / 25
    ) * 25;
  }
  recommendedKcal = Math.min(MAX_CALORIES, Math.max(floor, recommendedKcal));

  const confidence: AdaptiveTdeeResult["confidence"] =
    spanDays >= 14 && loggedDays >= 10 ? "high" : spanDays >= 7 && loggedDays >= 5 ? "medium" : "low";

  return {
    status: "ok",
    maintenanceKcal,
    avgIntake,
    weightDeltaKg,
    spanDays,
    loggedDays,
    confidence,
    recommendedKcal,
    floorKcal: floor,
    goalAdjustment: adjust,
    reason: "Weight trend aur average intake se estimate kiya gaya (approximate).",
  };
}
