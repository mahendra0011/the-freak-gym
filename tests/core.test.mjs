import test from "node:test";
import assert from "node:assert/strict";

import {
  bmr,
  tdee,
  calculateTargets,
  bmi,
  bmiCategory,
  idealWeight,
  bodyFatNavy,
  bodyFatBmi,
  oneRm,
  proteinNeed,
  waterNeed,
  caloriesBurned,
  goalWeeks,
  adaptiveTdee,
} from "../lib/os/nutrition.ts";
import {
  cardioCalories,
  formatDuration,
  formatPace,
  haversineKm,
  isValidGeoPoint,
  routeDistanceKm,
} from "../lib/os/cardioMath.ts";
import { exerciseCues, pickAlternatives } from "../lib/os/exerciseGuide.ts";
import {
  addDays,
  daysBetween,
  daysLeft,
  deriveMemberStatus,
  duesAgingBucket,
  daysOverdue,
  earlyRenewalBonusDays,
  freezeDaysRemaining,
  proRataValue,
  upgradeDifference,
} from "../lib/os/membership.ts";
import { generateWorkoutPlan, muscleRecovery, readinessScore, SIGNATURE_PROGRAMS, programToPlan } from "../lib/os/workout.ts";
import { adaptiveTdee as adaptiveEnergy, calorieFloor } from "../lib/os/tdee.ts";
import { summarizeHealth } from "../lib/os/wearables-summary.ts";
import { normalizeLang, t } from "../lib/os/i18n.ts";
import { toCsv, neutralizeCell } from "../lib/os/csv.ts";
import { isSafePushEndpoint } from "../lib/os/pushEndpoint.ts";
import { checkCronSecret } from "../lib/auth/cron-secret.ts";
import { isDemoAccountEmail } from "../lib/auth/demo.ts";
import { formatMoney, formatINR, istDate } from "../lib/os/format.ts";
import { goalCalorieAdjustment } from "../lib/os/tdee.ts";
import { rateLimited } from "../lib/auth/rate-limit.ts";
import { emailConfigured, sendOtpEmail } from "../lib/auth/email.ts";
import { EXERCISES_SEED, FOODS_SEED } from "../lib/os/seeds.ts";
import { createQrToken, verifyQrToken } from "../lib/os/qr.ts";

/* ---------------- Nutrition ---------------- */

test("bmr matches Mifflin-St Jeor", () => {
  assert.equal(bmr("male", 80, 180, 30), 1780);
  // female: 10*60 + 6.25*160 - 5*25 - 161 = 1314
  assert.equal(bmr("female", 60, 160, 25), 1314);
});

test("tdee applies activity factor", () => {
  assert.equal(tdee(1780, "moderate"), Math.round(1780 * 1.55));
});

test("calculateTargets never drops below safety floors", () => {
  const female = calculateTargets({
    sex: "female",
    weightKg: 45,
    heightCm: 150,
    age: 50,
    activity: "sedentary",
    goal: "fat_loss_aggressive",
  });
  assert.ok(female.targetCalories >= 1200, `female floor got ${female.targetCalories}`);

  const male = calculateTargets({
    sex: "male",
    weightKg: 60,
    heightCm: 165,
    age: 40,
    activity: "sedentary",
    goal: "fat_loss_aggressive",
  });
  assert.ok(male.targetCalories >= 1500, `male floor got ${male.targetCalories}`);
});

test("calorie calculator matches the spec example (Rahul 25M 78kg 175cm, moderate, fat loss)", () => {
  const t = calculateTargets({
    sex: "male",
    weightKg: 78,
    heightCm: 175,
    age: 25,
    activity: "moderate",
    goal: "fat_loss",
  });
  assert.equal(t.bmr, 1754); // 1753.75 unrounded
  assert.equal(t.tdee, 2718); // 1753.75 * 1.55
  assert.equal(t.targetCalories, 2218); // ~-500 kcal deficit
  assert.equal(t.method, "mifflin_st_jeor");
  assert.equal(t.proteinG, 156); // 2.0 g/kg
  assert.ok(t.fatG >= 60 && t.fatG <= 70, `fat ${t.fatG}`);
  assert.ok(t.carbsG >= 235 && t.carbsG <= 260, `carbs ${t.carbsG}`);
  assert.equal(t.goalAdjustment, -500);
  assert.deepEqual(t.warnings, []);
});

test("body-fat input switches BMR to Katch-McArdle", () => {
  const t = calculateTargets({
    sex: "male",
    weightKg: 78,
    heightCm: 175,
    age: 25,
    activity: "moderate",
    goal: "maintain",
    bodyFatPct: 20,
  });
  assert.equal(t.method, "katch_mcardle");
  // 370 + 21.6 * (78 * 0.8) = 370 + 21.6 * 62.4 = 1717.84
  assert.equal(t.bmr, 1718);
});

test("calorie calculator emits safety warnings", () => {
  const teen = calculateTargets({ sex: "male", weightKg: 60, heightCm: 170, age: 16, activity: "moderate", goal: "maintain" });
  assert.ok(teen.warnings.some((w) => /under-18/i.test(w)));

  const pregnant = calculateTargets({
    sex: "female",
    weightKg: 62,
    heightCm: 162,
    age: 29,
    activity: "light",
    goal: "fat_loss",
    conditions: "pregnant",
  });
  assert.ok(pregnant.warnings.some((w) => /pregnan|breastfeed/i.test(w)));

  const medical = calculateTargets({
    sex: "male",
    weightKg: 85,
    heightCm: 172,
    age: 45,
    activity: "sedentary",
    goal: "fat_loss",
    conditions: "diabetes, hypertension",
  });
  assert.ok(medical.warnings.some((w) => /medical condition/i.test(w)));
  assert.ok(medical.targetCalories >= 1500);
});

test("body-fat BMI estimate and endurance goal stay in range", () => {
  const bf = bodyFatBmi("male", 25, 78, 175);
  assert.ok(bf != null && bf > 10 && bf < 35, `bf ${bf}`);
  const end = calculateTargets({ sex: "female", weightKg: 55, heightCm: 165, age: 28, activity: "very", goal: "endurance" });
  assert.ok(end.proteinG > 0 && end.carbsG > end.proteinG);
  assert.equal(end.goalAdjustment, 0);
});

test("macros add up to target calories (±5 kcal)", () => {
  const t = calculateTargets({
    sex: "male",
    weightKg: 75,
    heightCm: 178,
    age: 28,
    activity: "moderate",
    goal: "lean_gain",
  });
  const kcal = t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9;
  assert.ok(Math.abs(kcal - t.targetCalories) <= 5, `${kcal} vs ${t.targetCalories}`);
  assert.ok(t.proteinG > 0 && t.fibreG > 0 && t.waterL > 0);
});

test("bmi and category", () => {
  assert.equal(bmi(70, 175), 22.9);
  assert.equal(bmiCategory(17), "Underweight");
  assert.equal(bmiCategory(22), "Healthy");
  assert.equal(bmiCategory(27), "Overweight");
  assert.equal(bmiCategory(33), "Obese");
});

test("ideal weight, navy body fat, 1rm, protein, water, MET", () => {
  assert.ok(Math.abs(idealWeight("male", 180) - 75) < 0.5, `${idealWeight("male", 180)}`);
  const bf = bodyFatNavy("male", 178, 38, 90);
  assert.ok(bf != null && bf > 15 && bf < 30, `bodyfat ${bf}`);
  assert.equal(oneRm(100, 5), 116.5);
  assert.ok(proteinNeed(70, "lean_gain") > proteinNeed(70, "maintain"));
  assert.ok(waterNeed(70) >= 2.5);
  assert.ok(caloriesBurned(6, 70, 1) > 0);
  const timeline = goalWeeks(80, 70, "fat_loss");
  assert.ok(timeline && timeline.weeks >= 15, JSON.stringify(timeline));
});

test("adaptive TDEE refuses to adjust with low logging", () => {
  const res = adaptiveTdee({
    currentTarget: 2000,
    avgKcalIn: 1900,
    weightTrendKgPerWeek: -0.4,
    goal: "fat_loss",
    loggingPct: 0.2,
  });
  assert.equal(res.adjusted, false);
  assert.equal(res.calories, 2000);
  assert.ok(res.reason.length > 0);
});

/* ---------------- Membership ---------------- */

test("date helpers are IST-safe and inclusive", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(daysBetween("2026-12-01", "2026-12-31"), 30);
  assert.equal(daysLeft("2026-12-31", "2026-12-21"), 10);
});

test("member status derives expiry states", () => {
  assert.equal(deriveMemberStatus({ storedStatus: "active", subscriptionEnd: "2026-12-31", today: "2026-12-10" }), "active");
  assert.equal(deriveMemberStatus({ storedStatus: "active", subscriptionEnd: "2026-12-31", today: "2026-12-28" }), "expiring_soon");
  assert.equal(deriveMemberStatus({ storedStatus: "active", subscriptionEnd: "2026-12-01", today: "2026-12-28" }), "expired");
  assert.equal(deriveMemberStatus({ storedStatus: "frozen", subscriptionEnd: "2027-12-01", today: "2026-12-28" }), "frozen");
});

test("dues aging buckets", () => {
  assert.equal(duesAgingBucket(0), "0-7");
  assert.equal(duesAgingBucket(8), "8-15");
  assert.equal(duesAgingBucket(16), "16-30");
  assert.equal(duesAgingBucket(31), "30+");
});

test("pro-rata, upgrade and freeze math", () => {
  assert.equal(proRataValue(3000, 30, 15), 1500);
  assert.equal(
    upgradeDifference({ oldPrice: 3000, oldPlanDays: 30, newPrice: 5000, newPlanDays: 30, remainingDays: 15 }),
    1000
  );
  assert.equal(freezeDaysRemaining(7, 2), 5);
  assert.equal(earlyRenewalBonusDays("2026-12-31", 7, "2026-12-20"), 7);
  assert.equal(earlyRenewalBonusDays("2026-12-31", 7, "2027-01-05"), 0);
});

/* ---------------- Workout ---------------- */

const pool = EXERCISES_SEED.map((e) => ({ ...e }));

test("workout generator returns requested split length", () => {
  for (const days of [2, 3, 4, 5, 6]) {
    const plan = generateWorkoutPlan(days, "gym", pool);
    assert.equal(plan.length, days, `days=${days}`);
    assert.ok(plan.every((d) => d.exercises.length > 0));
  }
});

test("bodyweight equipment filter avoids gym-only moves", () => {
  const plan = generateWorkoutPlan(3, "bodyweight", pool);
  const allowed = new Set(["bodyweight", "home", "dumbbell"]);
  for (const day of plan) {
    for (const ex of day.exercises) {
      assert.ok(allowed.has(ex.equipment), `${ex.name} uses ${ex.equipment}`);
    }
  }
});

test("muscle recovery decays with hours", () => {
  const fresh = muscleRecovery([{ exerciseName: "Bench", musclePrimary: "chest", weightKg: 60, reps: 8, hoursAgo: 2 }]);
  const old = muscleRecovery([{ exerciseName: "Bench", musclePrimary: "chest", weightKg: 60, reps: 8, hoursAgo: 70 }]);
  const chestFresh = fresh.find((r) => r.muscle === "chest")?.recoveredPct ?? 0;
  const chestOld = old.find((r) => r.muscle === "chest")?.recoveredPct ?? 0;
  assert.ok(chestOld > chestFresh);
  assert.ok(chestFresh >= 0 && chestFresh <= 100);
});

test("readiness score stays in range", () => {
  assert.ok(readinessScore({ avgRecoveryPct: 0 }) >= 0);
  assert.ok(readinessScore({ avgRecoveryPct: 100 }) <= 100);
});

/* ---------------- Seeds ---------------- */

test("food seed has usable macros and diet types", () => {
  assert.ok(FOODS_SEED.length >= 30);
  for (const f of FOODS_SEED) {
    assert.ok(f.kcal > 0, `${f.name} kcal`);
    assert.ok(f.protein >= 0 && f.carb >= 0 && f.fat >= 0, f.name);
    assert.ok(["veg", "nonveg", "egg", "jain", "vegan"].includes(f.dietType), `${f.name}: ${f.dietType}`);
  }
});

test("exercise seed covers every muscle group", () => {
  const muscles = new Set(EXERCISES_SEED.map((e) => e.musclePrimary));
  for (const m of ["chest", "back", "legs", "shoulders", "biceps", "triceps", "core"]) {
    assert.ok(muscles.has(m), `missing ${m}`);
  }
});

/* ---------------- QR ---------------- */

test("QR token verifies only inside its window", () => {
  process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-secret-for-unit-tests";
  process.env.QR_SECRET = process.env.QR_SECRET || "test-qr-secret";
  const token = createQrToken("member-1", "gym-1");
  const payload = verifyQrToken(token);
  assert.deepEqual(payload, { memberId: "member-1", gymId: "gym-1" });
  // Tampered payload must fail signature verification.
  const tampered = token.replace("member-1", "member-2");
  assert.equal(verifyQrToken(tampered), null);
});

/* ---------------- Adaptive TDEE (energy balance) ---------------- */

test("adaptive TDEE estimates maintenance from intake + weight trend", () => {
  const intake = Array.from({ length: 14 }, (_, i) => ({
    date: `2026-12-${String(i + 1).padStart(2, "0")}`,
    kcal: 2200,
  }));
  const res = adaptiveEnergy({
    weights: [
      { date: "2026-12-01", weightKg: 80 },
      { date: "2026-12-04", weightKg: 80 },
      { date: "2026-12-08", weightKg: 79.6 },
      { date: "2026-12-12", weightKg: 79.2 },
      { date: "2026-12-15", weightKg: 79 },
    ],
    intake,
    sex: "male",
    goal: "maintain",
    currentTarget: 2300,
  });
  assert.equal(res.status, "ok");
  // Losing ~1kg in 14d on 2200 intake => maintenance ~ 2200 + 550 = 2750 (within ~15% cap of 2300 => 2645)
  assert.ok(res.maintenanceKcal >= 2400 && res.maintenanceKcal <= 2850, `${res.maintenanceKcal}`);
  assert.ok(res.recommendedKcal >= 1500 && res.recommendedKcal <= 2645, `${res.recommendedKcal}`);
});

test("adaptive TDEE refuses with too little data", () => {
  const res = adaptiveEnergy({
    weights: [{ date: "2026-12-01", weightKg: 80 }],
    intake: [],
    sex: "female",
  });
  assert.equal(res.status, "insufficient");
  assert.equal(res.recommendedKcal, null);
});

test("calorie floors are sex-aware", () => {
  assert.equal(calorieFloor("female"), 1200);
  assert.equal(calorieFloor("male"), 1500);
});

test("signature programs: 20 presets, each generates a plan", () => {
  assert.ok(SIGNATURE_PROGRAMS.length >= 20);
  for (const p of SIGNATURE_PROGRAMS) {
    const plan = programToPlan(p, pool);
    assert.equal(plan.length, p.daysPerWeek, p.id);
  }
});

test("exercise seed is expanded", () => {
  assert.ok(EXERCISES_SEED.length >= 500, `${EXERCISES_SEED.length}`);
  assert.equal(new Set(EXERCISES_SEED.map((e) => e.name.toLowerCase())).size, EXERCISES_SEED.length);
});

test("food seed is expanded", () => {
  assert.ok(FOODS_SEED.length >= 500, `${FOODS_SEED.length}`);
  assert.equal(new Set(FOODS_SEED.map((f) => f.name.toLowerCase())).size, FOODS_SEED.length);
});

test("wearable summary averages nullable fields", () => {
  const s = summarizeHealth([
    { date: "2026-12-01", source: "api", steps: 8000, activeKcal: 300, restingHr: 70, sleepHours: 7, distanceKm: 5 },
    { date: "2026-12-02", source: "api", steps: 10000, activeKcal: null, restingHr: 66, sleepHours: null, distanceKm: null },
  ]);
  assert.equal(s.days, 2);
  assert.equal(s.avgSteps, 9000);
  assert.equal(s.avgRestingHr, 68);
  assert.equal(s.totalActiveKcal, 300);
});

test("member i18n normalizes and translates", () => {
  assert.equal(normalizeLang("hi"), "hi");
  assert.equal(normalizeLang("fr"), "en");
  assert.equal(normalizeLang("pa"), "pa");
  assert.equal(normalizeLang("ta"), "ta");
  assert.equal(t("hi", "diet"), "आहार");
  assert.equal(t("en", "diet"), "Diet");
  assert.ok(t("pa", "home").length > 0);
  assert.ok(t("mr", "home").length > 0);
  assert.ok(t("gu", "home").length > 0);
  assert.ok(t("ta", "home").length > 0);
});

test("csv writer quotes commas, quotes and newlines", () => {
  const csv = toCsv([["a", "b"], ["x,y", 'say "hi"'], ["line1\nline2", "plain"]]);
  assert.ok(csv.includes('"x,y"'));
  assert.ok(csv.includes('"say ""hi"""'));
  assert.ok(csv.includes('"line1\nline2"'));
  assert.ok(csv.endsWith("plain"));
});

test("formatMoney uses gym currency with INR fallback", () => {
  assert.ok(formatINR(1500).includes("₹") || formatINR(1500).includes("INR"));
  assert.ok(formatMoney(1500, "USD").includes("$"));
  assert.ok(formatMoney(1500, "XX").includes("₹") || formatMoney(1500, "XX").includes("INR"));
  assert.ok(formatMoney(1500, null).includes("₹") || formatMoney(1500, null).includes("INR"));
});

test("goal calorie adjustments are sane", () => {
  assert.ok(goalCalorieAdjustment("fat_loss") < 0);
  assert.ok(goalCalorieAdjustment("bulk") > 0);
  assert.equal(goalCalorieAdjustment("maintain"), 0);
  assert.equal(goalCalorieAdjustment(null), 0);
});

test("rate limiter blocks after limit in window", () => {
  const key = `test:${Date.now()}`;
  assert.equal(rateLimited(key, 3, 60000), false);
  assert.equal(rateLimited(key, 3, 60000), false);
  assert.equal(rateLimited(key, 3, 60000), false);
  assert.equal(rateLimited(key, 3, 60000), true);
});

test("email OTP sender reports unconfigured without API key", async () => {
  const prev = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    assert.equal(emailConfigured(), false);
    const res = await sendOtpEmail("someone@example.com", "123456");
    assert.deepEqual(res, { sent: false, configured: false });
  } finally {
    if (prev) process.env.RESEND_API_KEY = prev;
  }
});
import { haversineMeters, parseLatLng, evaluateGeoFence } from "../lib/os/geo.ts";

test("geo-fence: member inside gym radius passes, outside fails", () => {
  const gym = { geoLat: 23.1696, geoLng: 79.9437, geoRadiusM: 250 };
  // ~110m away
  const inside = evaluateGeoFence({ lat: 23.1706, lng: 79.9437 }, gym);
  assert.equal(inside.configured, true);
  assert.equal(inside.inside, true);
  assert.ok(inside.distanceM >= 90 && inside.distanceM <= 140);
  // ~2.8km away (at home across town)
  const outside = evaluateGeoFence({ lat: 23.19, lng: 79.965 }, gym);
  assert.equal(outside.configured, true);
  assert.equal(outside.inside, false);
  // no coordinates yet -> not inside (QR must not render)
  const noPoint = evaluateGeoFence(null, gym);
  assert.equal(noPoint.configured, true);
  assert.equal(noPoint.inside, false);
  assert.equal(noPoint.distanceM, -1);
});

test("geo-fence: unconfigured gym imposes no restriction", () => {
  const gym = { geoLat: null, geoLng: null, geoRadiusM: 250 };
  assert.deepEqual(evaluateGeoFence(null, gym), { configured: false });
  assert.deepEqual(evaluateGeoFence({ lat: 0, lng: 0 }, gym), { configured: false });
});

test("geo helpers: haversine sanity + lat/lng parsing", () => {
  assert.equal(haversineMeters({ lat: 23.1696, lng: 79.9437 }, { lat: 23.1696, lng: 79.9437 }), 0);
  // 0.01 degree latitude ~ 1.11 km
  const d = haversineMeters({ lat: 23.17, lng: 79.94 }, { lat: 23.18, lng: 79.94 });
  assert.ok(d >= 1000 && d <= 1250);
  assert.deepEqual(parseLatLng("23.1696", "79.9437"), { lat: 23.1696, lng: 79.9437 });
  assert.equal(parseLatLng(undefined, "79.9"), null);
  assert.equal(parseLatLng("999", "79.9"), null);
  assert.equal(parseLatLng("abc", "79.9"), null);
});

import { normalizeAttendanceMethods, DEFAULT_ATTENDANCE_METHODS } from "../lib/os/attendanceSettings.ts";

test("attendance methods: defaults and normalization", () => {
  assert.deepEqual(DEFAULT_ATTENDANCE_METHODS, { qr: false, manual: true, biometric: false, geoFence: true, card: false, pin: false, gateQr: false });
  assert.deepEqual(normalizeAttendanceMethods(undefined), DEFAULT_ATTENDANCE_METHODS);
  assert.deepEqual(normalizeAttendanceMethods(null), DEFAULT_ATTENDANCE_METHODS);
  assert.deepEqual(normalizeAttendanceMethods({}), DEFAULT_ATTENDANCE_METHODS);
  assert.deepEqual(
    normalizeAttendanceMethods({ qr: false, manual: true, biometric: true, geoFence: false, card: false, pin: false, gateQr: true }),
    { qr: false, manual: true, biometric: true, geoFence: false, card: false, pin: false, gateQr: true }
  );
  // non-boolean junk falls back to defaults per key
  assert.deepEqual(normalizeAttendanceMethods({ qr: "no", biometric: 1 }), DEFAULT_ATTENDANCE_METHODS);
});

import { normalizeAttendanceConfig, DEFAULT_ATTENDANCE_CONFIG } from "../lib/os/attendanceSettings.ts";
import { clampQrWindow } from "../lib/os/qr.ts";

test("attendance config: defaults, clamping and junk fallback", () => {
  assert.deepEqual(normalizeAttendanceConfig(undefined), DEFAULT_ATTENDANCE_CONFIG);
  const cfg = normalizeAttendanceConfig({
    qr: { expirySeconds: 9999, oneTimeUse: false },
    face: { deviceSn: "ABC123", duplicateMinutes: 0, autoRemoveExpired: false },
    card: { readerType: "NFC phone", allowCardReplace: false },
    pin: { pinLength: 9, maxAttempts: 2 },
  });
  assert.equal(cfg.qr.expirySeconds, 300);
  assert.equal(cfg.qr.oneTimeUse, false);
  assert.equal(cfg.face.deviceSn, "ABC123");
  assert.equal(cfg.face.duplicateMinutes, 1);
  assert.equal(cfg.face.autoRemoveExpired, false);
  assert.equal(cfg.face.deviceName, "Main Gate");
  assert.equal(cfg.card.readerType, "NFC phone");
  assert.equal(cfg.card.allowCardReplace, false);
  assert.equal(cfg.pin.pinLength, 6);
  assert.equal(cfg.pin.maxAttempts, 3);
});

test("qr token honours configured window and rejects wrong-window tokens", () => {
  assert.equal(clampQrWindow(45), 45);
  assert.equal(clampQrWindow(5), 15);
  assert.equal(clampQrWindow(undefined), 30);
  const memberId = "2d6d3a26-f69c-4888-8aa1-66e9fccdf8b0";
  const gymId = "9957324a-b203-4332-914d-9071965a5743";
  const tok45 = createQrToken(memberId, gymId, 45);
  assert.deepEqual(verifyQrToken(tok45, 45), { memberId, gymId });
  // verified against a different window -> window number differs -> rejected
  assert.equal(verifyQrToken(tok45, 30), null);
  const tok30 = createQrToken(memberId, gymId);
  assert.ok(verifyQrToken(tok30));
  assert.equal(verifyQrToken(tok30 + "x"), null);
  assert.equal(verifyQrToken("garbage"), null);
});

import { deriveDailyPin, createGateQrToken, verifyGateQrToken } from "../lib/os/gatePin.ts";

test("gate pin: daily derivation stable within a day, changes next day", () => {
  const gym = "9957324a-b203-4332-914d-9071965a5743";
  const a = deriveDailyPin(gym, "2026-12-15");
  assert.equal(a, deriveDailyPin(gym, "2026-12-15"));
  assert.match(a, /^\d{6}$/);
  assert.notEqual(a, deriveDailyPin(gym, "2026-12-16"));
  assert.notEqual(a, deriveDailyPin("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "2026-12-15"));
});

test("gate qr token: verifies fresh, previous window ok, stale/tampered rejected", () => {
  const gym = "9957324a-b203-4332-914d-9071965a5743";
  const base = Math.floor(Date.now() / 1000 / 60) * 60; // aligned to a 1-minute window
  const token = createGateQrToken(gym, base);
  const ok = verifyGateQrToken(token, base);
  assert.ok(ok);
  assert.equal(ok.gymId, gym);
  assert.equal(ok.pin, deriveDailyPin(gym));
  assert.ok(verifyGateQrToken(token, base + 119)); // previous window still accepted
  assert.equal(verifyGateQrToken(token, base + 121), null); // stale screenshot dead
  const tampered = token.replace(/\.(\d{6})\./, ".000000.");
  assert.equal(verifyGateQrToken(tampered, base), null);
  assert.equal(verifyGateQrToken("FGATE1.nope", base), null);
});

/* ---------------- Security regressions (audit fixes) ---------------- */

test("csv writer neutralizes spreadsheet formula prefixes in data rows", () => {
  const csv = toCsv([
    ["name", "phone"],
    ["=cmd|' /C calc'!A0", "123"],
    ["+91 98765", "@evil", "-2+3", "\t=SUM(A1)"],
    ["Normal Name", "999"],
  ]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.includes("'+91 98765"));
  assert.ok(csv.includes("'@evil"));
  assert.ok(csv.includes("'-2+3"));
  assert.ok(csv.includes("'\t=SUM(A1)"));
  assert.ok(csv.includes("Normal Name"));
  assert.equal(neutralizeCell("hello"), "hello");
  assert.equal(neutralizeCell("=2+5"), "'=2+5");
});

test("push endpoints must be public https URLs (no SSRF targets)", () => {
  assert.equal(isSafePushEndpoint("https://fcm.googleapis.com/fcm/send/abc"), true);
  assert.equal(isSafePushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/xyz"), true);
  assert.equal(isSafePushEndpoint("http://fcm.googleapis.com/send"), false);
  assert.equal(isSafePushEndpoint("https://127.0.0.1/hook"), false);
  assert.equal(isSafePushEndpoint("https://192.168.1.10/hook"), false);
  assert.equal(isSafePushEndpoint("https://10.0.0.5/hook"), false);
  assert.equal(isSafePushEndpoint("https://172.16.0.9/hook"), false);
  assert.equal(isSafePushEndpoint("https://169.254.169.254/latest/meta-data"), false);
  assert.equal(isSafePushEndpoint("https://localhost/hook"), false);
  assert.equal(isSafePushEndpoint("not a url"), false);
});

test("cron secret check fails closed and compares in constant time", () => {
  const prev = process.env.CRON_SECRET;
  try {
    delete process.env.CRON_SECRET;
    assert.equal(checkCronSecret(""), "unconfigured");
    assert.equal(checkCronSecret("anything"), "unconfigured");
    process.env.CRON_SECRET = "";
    assert.equal(checkCronSecret(""), "unconfigured");
    process.env.CRON_SECRET = "s3cret-value";
    assert.equal(checkCronSecret("s3cret-value"), "ok");
    assert.equal(checkCronSecret("wrong"), "unauthorized");
    assert.equal(checkCronSecret(null), "unauthorized");
    assert.equal(checkCronSecret(""), "unauthorized");
  } finally {
    if (prev === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prev;
  }
});

test("mongo sidecar helpers are safe no-ops when unconfigured", async () => {
  const prevUri = process.env.MONGODB_URI;
  const prevLegacy = process.env.MONGO_URI;
  delete process.env.MONGODB_URI;
  delete process.env.MONGO_URI;
  try {
    const mongo = await import("../lib/os/mongo.ts");
    assert.equal(mongo.mongoConfigured(), false);
    assert.equal(await mongo.getMongoDb(), null);
    assert.equal(
      await mongo.saveAiArtifact({ kind: "food-log", gymId: "g1", payload: { items: [] } }),
      false
    );
    assert.equal(
      await mongo.logActivityEvent({ gymId: "g1", action: "test.event" }),
      false
    );
  } finally {
    if (prevUri !== undefined) process.env.MONGODB_URI = prevUri;
    if (prevLegacy !== undefined) process.env.MONGO_URI = prevLegacy;
  }
});

test("seeded demo emails are recognized", () => {
  assert.equal(isDemoAccountEmail("demo@thefreakgym.in"), true);
  assert.equal(isDemoAccountEmail("demo-owner@thefreakgym.in"), true);
  assert.equal(isDemoAccountEmail("member3@thefreakgym.in"), true);
  assert.equal(isDemoAccountEmail("owner@realgym.com"), false);
  assert.equal(isDemoAccountEmail(null), false);
});


/* ---------------- Cardio math ---------------- */
test("haversine and route distance", () => {
  // 1 degree of latitude is about 111.19 km on a sphere of radius 6371 km.
  const d = haversineKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
  assert.ok(d > 111 && d < 111.4, `unexpected 1-degree distance: ${d}`);
  assert.equal(haversineKm({ lat: 12.97, lng: 77.59 }, { lat: 12.97, lng: 77.59 }), 0);
  // Two 0.001-degree latitude steps ~ 111.2 m each.
  const route = [
    { lat: 12.97, lng: 77.59 },
    { lat: 12.971, lng: 77.59 },
    { lat: 12.972, lng: 77.59 },
  ];
  const total = routeDistanceKm(route);
  assert.ok(total > 0.2 && total < 0.24, `unexpected route distance: ${total}`);
  assert.equal(routeDistanceKm([]), 0);
  assert.equal(routeDistanceKm([{ lat: 0, lng: 0 }]), 0);
  // Invalid points are skipped.
  assert.equal(routeDistanceKm([{ lat: 0, lng: 0 }, { lat: 95, lng: 0 }]), 0);
});

test("geo point validation", () => {
  assert.equal(isValidGeoPoint({ lat: 12.9, lng: 77.5 }), true);
  assert.equal(isValidGeoPoint({ lat: 91, lng: 0 }), false);
  assert.equal(isValidGeoPoint({ lat: 0, lng: -181 }), false);
  assert.equal(isValidGeoPoint({ lat: Number.NaN, lng: 0 }), false);
  assert.equal(isValidGeoPoint(null), false);
  assert.equal(isValidGeoPoint({ lat: "12", lng: 77 }), false);
});

test("cardio calories scale with weight and distance per activity", () => {
  // 70 kg, 5 km: run ~363, walk ~186, cycle ~112 kcal.
  assert.equal(cardioCalories("run", 70, 5), 363);
  assert.equal(cardioCalories("walk", 70, 5), 186);
  assert.equal(cardioCalories("cycle", 70, 5), 112);
  assert.equal(cardioCalories("run", 0, 5), 0);
  assert.equal(cardioCalories("run", 70, 0), 0);
  assert.equal(cardioCalories("run", 70, -3), 0);
  assert.equal(cardioCalories("run", 70, 10), 725);
  assert.ok(cardioCalories("run", 80, 5) > cardioCalories("run", 70, 5));
});

test("cardio duration, pace and speed formatting", () => {
  assert.equal(formatDuration(0), "00:00");
  assert.equal(formatDuration(65), "01:05");
  assert.equal(formatDuration(3661), "1:01:01");
  assert.equal(formatDuration(-5), "00:00");
  // 5 km in 25 min = 5:00 /km.
  assert.equal(formatPace("run", 5, 1500), "5:00 /km");
  assert.equal(formatPace("walk", 5, 1500), "5:00 /km");
  // 20 km in 1 h = 20.0 km/h.
  assert.equal(formatPace("cycle", 20, 3600), "20.0 km/h");
  assert.equal(formatPace("run", 0, 100), "--");
  assert.equal(formatPace("run", 5, 0), "--");
  // Rounding when seconds land on 60 must carry into minutes.
  assert.equal(formatPace("run", 1, 119.9), "2:00 /km");
});

/* ---------------- Exercise guide ---------------- */
test("exercise cues include setup, execution, tempo and breathing", () => {
  const cues = exerciseCues("chest", "dumbbell");
  assert.match(cues, /^Setup: Choose a pair of dumbbells/);
  assert.match(cues, /Execution: Press or raise the weight in front of the chest/);
  assert.match(cues, /Tempo: /);
  assert.match(cues, /Breathing: /);
  assert.equal(cues.split("\n").length, 4);
  assert.match(exerciseCues("unknown_muscle", "unknown_equipment"), /^Setup: Set up with a safe load/);
  assert.match(exerciseCues("back", null), /Execution: Pull with the elbows/);
  assert.equal(exerciseCues("quads", "gym"), exerciseCues("quads", "gym"));
});

test("pickAlternatives prefers same muscle and same equipment", () => {
  const all = [
    { id: "1", name: "Barbell Bench Press", musclePrimary: "chest", equipment: "gym", difficulty: "intermediate" },
    { id: "2", name: "Dumbbell Bench Press", musclePrimary: "chest", equipment: "dumbbell", difficulty: "intermediate" },
    { id: "3", name: "Incline Dumbbell Press", musclePrimary: "chest", equipment: "dumbbell", difficulty: "beginner" },
    { id: "4", name: "Push Up", musclePrimary: "chest", equipment: "bodyweight", difficulty: "beginner" },
    { id: "5", name: "Barbell Row", musclePrimary: "back", equipment: "gym", difficulty: "intermediate" },
  ];
  const current = all[1]; // dumbbell bench press
  const alts = pickAlternatives(all, current, 3);
  assert.equal(alts.length, 3);
  assert.equal(alts[0].id, "3"); // same muscle + equipment + difficulty bonus ordering
  assert.ok(alts.every((a) => a.musclePrimary === "chest" && a.id !== current.id));
  assert.equal(pickAlternatives(all, current, 1).length, 1);
  assert.equal(pickAlternatives(all, current, 0).length, 0);
  // No alternatives for a muscle that has only the current exercise.
  assert.deepEqual(pickAlternatives(all, all[4], 3), []);
});

/* ------------------------------------------------------------------ */
/* Wellness engine pure helpers                                        */
/* ------------------------------------------------------------------ */
import { computeRecovery, sessionLoadScore } from "../lib/os/recovery.ts";
import { detectWorkoutKind, gymSyncTargets } from "../lib/os/gymSyncDiet.ts";
import { FASTING_MODES, getFastingPlan, adjustFastingTargets, isFastingMode } from "../lib/os/fasting.ts";
import { buildInjuryPlan, isExerciseContraindicated, adaptExercisesForInjury } from "../lib/os/injuryPlan.ts";
import {
  levelForXp,
  computeStreak,
  computeXp,
  computeBadges,
  monthRange,
  monthlyChallengeTemplates,
} from "../lib/os/gamification.ts";

const shiftDay = (iso, delta) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
};

test("recovery score rewards good sleep and flags overtraining", () => {
  const good = computeRecovery({
    sleepHours: 8,
    sleepQuality: 5,
    hrvMs: 70,
    restingHr: 55,
    soreness: 1,
    stress: 1,
    mood: 5,
    hardSets48h: 0,
  });
  assert.equal(good.band, "green");
  assert.ok(good.score >= 85 && good.score <= 100);
  assert.equal(good.trainingAdvice, "heavy");
  assert.ok(good.factors.length >= 4);

  const bad = computeRecovery({
    sleepHours: 4,
    sleepQuality: 1,
    hrvMs: 20,
    restingHr: 85,
    soreness: 5,
    stress: 5,
    mood: 1,
    hardSets48h: 25,
  });
  assert.equal(bad.band, "red");
  assert.ok(bad.score < 45);
  assert.ok(["rest", "light"].includes(bad.trainingAdvice));

  const empty = computeRecovery({});
  assert.ok(empty.score >= 0 && empty.score <= 100);
  assert.ok(empty.factors.length === 0);
});

test("session load ignores warm-up sets and scales with RPE", () => {
  assert.equal(sessionLoadScore([]), 0);
  assert.equal(sessionLoadScore([{ setType: "warmup", rpe: 10 }]), 0);
  assert.equal(sessionLoadScore([{ reps: 8, rpe: 7 }]), 1);
  assert.equal(sessionLoadScore([{ reps: 5, rpe: 8 }, { reps: 5, rpe: 9 }]), 2.7);
  assert.equal(sessionLoadScore([{ reps: 5, rpe: null }, { reps: 5 }]), 2);
});

test("gym-synced diet detects the training kind and scales macros", () => {
  assert.equal(detectWorkoutKind({ hasWorkout: false }), "rest");
  assert.equal(detectWorkoutKind({ hasWorkout: false, cardioKm: 4 }), "cardio");
  assert.equal(detectWorkoutKind({ hasWorkout: true, title: "Leg Day", muscleGroups: ["legs"] }), "legs");
  assert.equal(detectWorkoutKind({ hasWorkout: true, title: "Push", muscleGroups: ["chest", "shoulders"] }), "push");
  assert.equal(detectWorkoutKind({ hasWorkout: true, title: "Pull", muscleGroups: ["back", "biceps"] }), "pull");

  const base = { calories: 2000, proteinG: 140, carbsG: 200, fatG: 55 };
  const legs = gymSyncTargets(base, "legs");
  assert.equal(legs.deltaKcal, 250);
  assert.equal(legs.deltaCarbs, 55);
  assert.equal(legs.targets.proteinG, 140);
  assert.equal(legs.targets.fatG, 55);
  assert.equal(legs.targets.calories, 2250);

  const rest = gymSyncTargets(base, "rest");
  assert.ok(rest.deltaKcal < 0);
  assert.ok(rest.targets.calories < 2000);
  assert.equal(rest.targets.proteinG, 140);

  const unknown = gymSyncTargets(base, "unknown");
  assert.equal(unknown.deltaKcal, 0);
  assert.deepEqual(unknown.targets, base);
});

test("fasting planner modes and safe calorie floor", () => {
  assert.equal(getFastingPlan("none"), null);
  assert.equal(getFastingPlan(null), null);
  assert.ok(isFastingMode("navratri"));
  assert.ok(isFastingMode("ramzan"));
  assert.equal(isFastingMode("keto"), false);
  for (const p of FASTING_MODES) {
    assert.ok(p.label.length > 2);
    assert.ok(p.mealIdeas.length >= 2);
    assert.ok(p.allowed.length >= 2 && p.avoid.length >= 2);
    assert.ok(p.medicalNote.length > 10);
  }
  const base = { calories: 2000, proteinG: 140 };
  assert.equal(adjustFastingTargets(base, "navratri").calories, 1850);
  assert.equal(adjustFastingTargets(base, "ekadashi").calories, 1300);
  assert.equal(adjustFastingTargets(base, "ramzan").calories, 2000);
  assert.equal(adjustFastingTargets(base, "karva_chauth").calories, 1700);
  // Never below the 1200 kcal floor.
  assert.equal(adjustFastingTargets({ calories: 1200, proteinG: 90 }, "ekadashi").calories, 1200);
  assert.equal(adjustFastingTargets({ calories: 1300, proteinG: 90 }, "navratri").calories, 1200);
});

test("injury mode builds a phased plan and swaps contraindicated exercises", () => {
  const plan = buildInjuryPlan("knee", 4, 4);
  assert.equal(plan.area, "knee");
  assert.equal(plan.areaLabel, "Knee");
  assert.equal(plan.schedule.length,4);
  assert.ok(plan.physio.length >= 3);
  assert.ok(plan.redFlags.length >= 4);
  assert.ok(plan.avoidExercises.some((e) => /squat/i.test(e)));
  assert.ok(isExerciseContraindicated("Barbell Back Squat", plan));
  assert.equal(isExerciseContraindicated("Barbell Bench Press", plan), false);
  assert.equal(isExerciseContraindicated("Barbell Back Squat", null), false);

  const list = [
    { name: "Barbell Back Squat", musclePrimary: "legs" },
    { name: "Barbell Bench Press", musclePrimary: "chest" },
  ];
  const pool = [
    { name: "Leg Press", musclePrimary: "legs" },
    { name: "Glute Bridge", musclePrimary: "legs" },
  ];
  const adapted = adaptExercisesForInjury(list, pool, plan);
  assert.equal(adapted.allowed.length, 2);
  assert.equal(adapted.allowed[0].name, "Glute Bridge");
  assert.equal(adapted.allowed[1].name, "Barbell Bench Press");
  assert.deepEqual(adapted.replaced, [{ from: "Barbell Back Squat", to: "Glute Bridge" }]);
  // No safe alternative in the pool -> exercise is removed and reported.
  const noAlt = adaptExercisesForInjury(list, [pool[0]], plan);
  assert.equal(noAlt.allowed.length, 1);
  assert.deepEqual(noAlt.replaced, [{ from: "Barbell Back Squat", to: null }]);
  // No plan -> untouched.
  assert.equal(adaptExercisesForInjury(list, pool, null).allowed, list);
  // High pain plan warns to see a doctor first.
  const severe = buildInjuryPlan("lower_back", 9, 2);
  assert.match(severe.schedule[0].focus, /doctor|physiotherapist/i);
});

test("gamification levels, streak, XP, badges and monthly challenges", () => {
  assert.equal(levelForXp(0).name, "Rookie");
  assert.equal(levelForXp(499).name, "Rookie");
  assert.equal(levelForXp(500).name, "Regular");
  assert.equal(levelForXp(1500).name, "Beast");
  const top = levelForXp(9999);
  assert.equal(top.name, "Legend");
  assert.equal(top.next, null);
  assert.equal(top.pct, 100);

  assert.equal(computeStreak([], "2026-03-10", shiftDay), 0);
  assert.equal(computeStreak(["2026-03-08", "2026-03-09", "2026-03-10"], "2026-03-10", shiftDay), 3);
  // Today not logged yet, but yesterday and before are: streak still counts.
  assert.equal(computeStreak(["2026-03-08", "2026-03-09"], "2026-03-10", shiftDay), 2);
  // Gap breaks the streak.
  assert.equal(computeStreak(["2026-03-07", "2026-03-09", "2026-03-10"], "2026-03-10", shiftDay), 2);

  const stats = {
    attendanceDays: 10,
    workoutDays: 8,
    foodLogDays: 5,
    cardioDays: 2,
    wellnessDays: 6,
    prCount: 3,
    challengeJoins: 1,
    posts: 2,
    workingSets: 40,
  };
  const xp = computeXp(stats);
  assert.equal(xp.total, xp.breakdown.reduce((a, b) => a + b.xp, 0));
  assert.equal(xp.total, 10 * 15 + 8 * 20 + 5 * 10 + 2 * 15 + 6 * 10 + 3 * 25 + 1 * 20 + 2 * 10 + 40 * 2);

  const badges = computeBadges({ ...stats, prCount: 5, cardioDays: 5, xp: xp.total, streakDays: 7, visitsThisMonth: 8, maxSteps: 10500, plankTotalSec: 320 });
  const earned = new Set(badges.filter((b) => b.earned).map((b) => b.id));
  for (const id of ["first_step", "first_workout", "pr_hunter", "streak_7", "visits_8", "steps_10k", "plank_5", "challenger", "cardio_5"]) {
    assert.ok(earned.has(id), `expected badge ${id}`);
  }
  assert.ok(badges.some((b) => b.id === "freak" && !b.earned));

  assert.deepEqual(monthRange("2026-02-15"), { start: "2026-02-01", end: "2026-02-28", label: "February 2026" });
  assert.deepEqual(monthRange("2024-02-10").end, "2024-02-29");
  const templates = monthlyChallengeTemplates("2026-02-15");
  assert.equal(templates.length, 2);
  assert.deepEqual(templates.map((t) => t.metric).sort(), ["plank", "steps"]);
  for (const t of templates) {
    assert.equal(t.startsOn, "2026-02-01");
    assert.equal(t.endsOn, "2026-02-28");
    assert.match(t.title, /February 2026/);
  }
});

/* ---------------- Health export import ---------------- */
import { parseHealthExport, toDate } from "../lib/os/health-import.ts";

test("health export dates keep the calendar day (no UTC shift)", () => {
  assert.equal(toDate("2026-12-18"), "2026-12-18");
  assert.equal(toDate("18/12/2026"), "2026-12-18");
  assert.equal(toDate("Dec 18, 2026"), "2026-12-18");
  assert.equal(toDate("not a date"), null);
  assert.equal(toDate(null), null);
});

test("health export parses CSV and JSON rows", () => {
  const csv = parseHealthExport(
    "date,steps,sleepHours,restingHr\n2026-12-17,8500,7.5,64\n2026-12-18,9200,6,66\n",
    "csv"
  );
  assert.equal(csv.error, undefined);
  assert.equal(csv.samples.length, 2);
  assert.deepEqual(csv.samples[0], {
    date: "2026-12-17",
    source: "csv",
    steps: 8500,
    activeKcal: null,
    restingHr: 64,
    sleepHours: 7.5,
    distanceKm: null,
  });

  const json = parseHealthExport(
    JSON.stringify({ samples: [{ day: "2026-12-18", steps: "9,100", activeKcal: 320 }] }),
    "fitbit"
  );
  assert.equal(json.samples.length, 1);
  assert.equal(json.samples[0].steps, 9100);
  assert.equal(json.samples[0].activeKcal, 320);
  assert.equal(json.samples[0].source, "fitbit");

  assert.match(parseHealthExport("", "csv").error ?? "", /empty/i);
  assert.match(parseHealthExport("date,steps\n", "csv").error ?? "", /header/i);
  assert.match(parseHealthExport("date,notes\n2026-12-18,ok\n", "csv").error ?? "", /No rows/);
});

test("istDate keeps the IST calendar day", () => {
  // 18:30 UTC = 00:00 IST next day.
  assert.equal(istDate("2026-12-17T18:30:00.000Z"), "2026-12-18");
  assert.equal(istDate("2026-12-18T04:59:00.000Z"), "2026-12-18");
  assert.equal(istDate("2026-12-18T18:30:00.000Z"), "2026-12-19");
  assert.equal(istDate("not-a-date"), "not-a-date");
});
