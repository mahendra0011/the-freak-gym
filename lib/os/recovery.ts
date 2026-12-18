/**
 * Daily recovery score (pure, client-safe).
 * Combines sleep, HRV, resting HR, soreness, stress, mood and recent training
 * load into a 0-100 readiness score and a plain-English training suggestion.
 */

export type RecoveryInput = {
  sleepHours?: number | null;
  /** 1 (poor) to 5 (great) */
  sleepQuality?: number | null;
  hrvMs?: number | null;
  restingHr?: number | null;
  /** 1 (fresh) to 5 (very sore) */
  soreness?: number | null;
  /** 1 (calm) to 5 (very stressed) */
  stress?: number | null;
  /** 1 (low) to 5 (great) */
  mood?: number | null;
  /** Hard working sets in the last 48 hours (warm-ups excluded). */
  hardSets48h?: number | null;
};

export type RecoveryBand = "green" | "amber" | "red";

export type RecoveryResult = {
  score: number;
  band: RecoveryBand;
  label: string;
  trainingAdvice: "heavy" | "moderate" | "light" | "rest";
  headline: string;
  suggestion: string;
  factors: { label: string; impact: number }[];
};

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function clamper(v: unknown, lo: number, hi: number): number | null {
  if (v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return clamp(n, lo, hi);
}

export function computeRecovery(input: RecoveryInput): RecoveryResult {
  let score = 70;
  const factors: { label: string; impact: number }[] = [];

  const sleep = clamper(input.sleepHours, 0, 16);
  if (sleep != null) {
    let impact = 0;
    if (sleep >= 7.5) impact = 12;
    else if (sleep >= 7) impact = 8;
    else if (sleep >= 6) impact = 2;
    else if (sleep >= 5) impact = -8;
    else impact = -16;
    score += impact;
    factors.push({ label: `Sleep ${sleep.toFixed(1)} h`, impact });
  }

  const sleepQuality = clamper(input.sleepQuality, 1, 5);
  if (sleepQuality != null) {
    const impact = Math.round((sleepQuality - 3) * 3);
    score += impact;
    factors.push({ label: `Sleep quality ${sleepQuality}/5`, impact });
  }

  const hrv = clamper(input.hrvMs, 0, 250);
  if (hrv != null) {
    let impact = 0;
    if (hrv >= 65) impact = 8;
    else if (hrv >= 50) impact = 3;
    else if (hrv >= 35) impact = -5;
    else impact = -12;
    score += impact;
    factors.push({ label: `HRV ${Math.round(hrv)} ms`, impact });
  }

  const soreness = clamper(input.soreness, 1, 5);
  if (soreness != null) {
    const impact = -Math.round((soreness - 1) * 6);
    score += impact;
    factors.push({ label: `Muscle soreness ${soreness}/5`, impact });
  }

  const stress = clamper(input.stress, 1, 5);
  if (stress != null) {
    const impact = -Math.round((stress - 1) * 4);
    score += impact;
    factors.push({ label: `Stress ${stress}/5`, impact });
  }

  const mood = clamper(input.mood, 1, 5);
  if (mood != null) {
    const impact = (mood - 3) * 2;
    score += impact;
    factors.push({ label: `Mood ${mood}/5`, impact });
  }

  const sets = clamper(input.hardSets48h, 0, 200);
  if (sets != null) {
    let impact = 0;
    if (sets >= 18) impact = -10;
    else if (sets >= 12) impact = -5;
    else if (sets <= 4) impact = 4;
    score += impact;
    factors.push({ label: `${Math.round(sets)} hard sets in 48 h`, impact });
  }

  score = clamp(Math.round(score), 0, 100);

  let band: RecoveryBand;
  let label: string;
  let trainingAdvice: RecoveryResult["trainingAdvice"];
  let headline: string;
  let suggestion: string;

  if (score >= 75) {
    band = "green";
    label = "Primed";
    trainingAdvice = "heavy";
    headline = "Heavy training day";
    suggestion = "You are well recovered. Push your top sets today and go for a new PR.";
  } else if (score >= 50) {
    band = "amber";
    label = "Steady";
    trainingAdvice = "moderate";
    headline = "Moderate session";
    suggestion = "Train as planned but trim the last set of each exercise and keep 1-2 reps in reserve.";
  } else if (score >= 35) {
    band = "red";
    label = "Run down";
    trainingAdvice = "light";
    headline = "Light day";
    suggestion = "Do technique work, mobility or a 20-30 minute walk. Keep weights light and stop if you feel worse.";
  } else {
    band = "red";
    label = "Wrecked";
    trainingAdvice = "rest";
    headline = "Rest and recover";
    suggestion = "Take a full rest day, hydrate, sleep 7-8 hours and aim for 20-30 g protein at each meal. See a doctor if you feel unwell.";
  }

  return { score, band, label, trainingAdvice, headline, suggestion, factors };
}

/** Rough session load: hard sets weighted by RPE (RPE 7 = 1, 8 = 1.2, 9+ = 1.5). */
export function sessionLoadScore(sets: { reps?: number | null; rpe?: number | null; setType?: string | null }[]): number {
  let load = 0;
  for (const s of sets) {
    if (s.setType === "warmup") continue;
    const rpe = Number(s.rpe ?? 7);
    const mult = rpe >= 9 ? 1.5 : rpe >= 8 ? 1.2 : 1;
    load += mult;
  }
  return Math.round(load * 10) / 10;
}
