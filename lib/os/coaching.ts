import { and, asc, count, desc, eq, gte, ilike, lte } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  bodyMetrics,
  dietPlanMeals,
  dietPlans,
  exercises,
  foodLogs,
  foods,
  memberGoals,
  members,
  nutritionTargets,
  users,
  workoutSets,
  workoutSessions,
} from "@/lib/db/schema";
import { calculateTargets, type ActivityLevel, type Goal, type Sex } from "./nutrition";
import { EXERCISES_SEED, FOODS_SEED } from "./seeds";
import { generateWorkoutPlan, muscleRecovery, readinessScore, type LoggedSet } from "./workout";
import { todayIST } from "./membership";

export class CoachingError extends Error {}

export async function ensureSeeds(gymId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [foodCount] = await tx.select({ n: count() }).from(foods);
    if (Number(foodCount?.n ?? 0) === 0) {
      await tx.insert(foods).values(
        FOODS_SEED.map((f) => ({
          name: f.name,
          category: f.category,
          servingUnit: f.servingUnit,
          gramsPerUnit: f.gramsPerUnit.toFixed(2),
          kcal: f.kcal,
          protein: f.protein.toFixed(2),
          carb: f.carb.toFixed(2),
          fat: f.fat.toFixed(2),
          fibre: f.fibre.toFixed(2),
          costEst: f.costEst.toFixed(2),
          dietType: f.dietType,
          verified: true,
        }))
      );
    }

    const [exCount] = await tx.select({ n: count() }).from(exercises);
    if (Number(exCount?.n ?? 0) === 0) {
      await tx.insert(exercises).values(
        EXERCISES_SEED.map((e) => ({
          name: e.name,
          musclePrimary: e.musclePrimary,
          muscleSecondary: e.muscleSecondary ?? null,
          equipment: e.equipment,
          difficulty: e.difficulty,
        }))
      );
    }
  });
}

export async function findGymIdByCode(code: string): Promise<string | null> {  const clean = code.trim().toLowerCase();
  if (clean.length < 6) return null;
  const { getDb } = await import("@/lib/db/client");
  const { gyms } = await import("@/lib/db/schema");
  const db = getDb();
  if (!db) return null;
  const rows = await db.select({ id: gyms.id }).from(gyms);
  const match = rows.find((g) => g.id.replace(/-/g, "").startsWith(clean.replace(/-/g, "")));
  return match?.id ?? null;
}

export type OnboardingInput = {
  goal: Goal;
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg?: number;
  activity: ActivityLevel;
  dietType: string;
  allergies?: string;
  conditions?: string;
  budget?: number;
  daysPerWeek: number;
  equipment: string;
  experience: string;
};

export async function saveOnboarding(
  gymId: string,
  memberId: string,
  input: OnboardingInput
): Promise<{ targetCalories: number }> {
  const targets = calculateTargets({
    sex: input.sex,
    weightKg: input.weightKg,
    heightCm: input.heightCm,
    age: input.age,
    activity: input.activity,
    goal: input.goal,
  });

  await withTenant(gymId, async (tx) => {
    await tx
      .insert(memberGoals)
      .values({
        memberId,
        goal: input.goal,
        targetWeight: input.targetWeightKg?.toString() ?? null,
        activityLevel: input.activity,
        dietType: input.dietType,
        allergies: input.allergies || null,
        conditions: input.conditions || null,
        budget: input.budget ?? null,
        heightCm: input.heightCm.toString(),
        weightKg: input.weightKg.toString(),
        daysPerWeek: input.daysPerWeek,
        equipment: input.equipment,
        experience: input.experience,
      })
      .onConflictDoUpdate({
        target: memberGoals.memberId,
        set: {
          goal: input.goal,
          targetWeight: input.targetWeightKg?.toString() ?? null,
          activityLevel: input.activity,
          dietType: input.dietType,
          allergies: input.allergies || null,
          conditions: input.conditions || null,
          budget: input.budget ?? null,
          heightCm: input.heightCm.toString(),
          weightKg: input.weightKg.toString(),
          daysPerWeek: input.daysPerWeek,
          equipment: input.equipment,
          experience: input.experience,
          updatedAt: new Date(),
        },
      });

    await tx.insert(nutritionTargets).values({
      memberId,
      bmr: targets.bmr,
      tdee: targets.tdee,
      calories: targets.targetCalories,
      proteinG: targets.proteinG,
      carbsG: targets.carbsG,
      fatG: targets.fatG,
      fibreG: targets.fibreG,
      waterL: targets.waterL.toFixed(2),
      validFrom: todayIST(),
    });

    await tx.insert(bodyMetrics).values({
      memberId,
      date: todayIST(),
      weightKg: input.weightKg.toString(),
    });
  });

  return { targetCalories: targets.targetCalories };
}

export type CoachingView = {
  goal: (typeof memberGoals.$inferSelect) | null;
  target: (typeof nutritionTargets.$inferSelect) | null;
  todayKcal: number;
  todayProtein: number;
  todayMeals: { label: string; kcal: number; protein: string }[];
  approvedMealsToday: { mealType: string; foodName: string; kcal: number; protein: string }[];
  draftPlanId: string | null;
  recovery: { muscle: string; recoveredPct: number }[];
  readiness: number;
  todayWorkout: { title: string; exercises: { name: string; musclePrimary: string }[] } | null;
  metrics: { date: string; weightKg: string | null }[];
  recentPrs: string[];
};

export async function getCoaching(
  gymId: string,
  memberId: string
): Promise<CoachingView> {
  await ensureSeeds(gymId);
  const today = todayIST();

  return withTenant(gymId, async (tx) => {
    const [goal] = await tx
      .select()
      .from(memberGoals)
      .where(eq(memberGoals.memberId, memberId))
      .limit(1);

    const [target] = await tx
      .select()
      .from(nutritionTargets)
      .where(eq(nutritionTargets.memberId, memberId))
      .orderBy(desc(nutritionTargets.validFrom))
      .limit(1);

    const dayStart = new Date(`${today}T00:00:00+05:30`);
    const dayEnd = new Date(dayStart.getTime() + 86400000);
    const todayLogs = await tx
      .select()
      .from(foodLogs)
      .where(and(eq(foodLogs.memberId, memberId), gte(foodLogs.loggedAt, dayStart), lte(foodLogs.loggedAt, dayEnd)))
      .orderBy(asc(foodLogs.loggedAt));

    const [approved] = await tx
      .select()
      .from(dietPlans)
      .where(and(eq(dietPlans.memberId, memberId), eq(dietPlans.status, "approved")))
      .orderBy(desc(dietPlans.createdAt))
      .limit(1);

    const [draft] = await tx
      .select({ id: dietPlans.id })
      .from(dietPlans)
      .where(and(eq(dietPlans.memberId, memberId), eq(dietPlans.status, "draft")))
      .orderBy(desc(dietPlans.createdAt))
      .limit(1);

    let approvedMealsToday: CoachingView["approvedMealsToday"] = [];
    if (approved) {
      const weekday = new Date(`${today}T00:00:00`).getDay();
      const dayIndex = (weekday + 6) % 7; // Monday = 0
      const meals = await tx
        .select()
        .from(dietPlanMeals)
        .where(and(eq(dietPlanMeals.planId, approved.id), eq(dietPlanMeals.dayIndex, dayIndex)))
        .orderBy(asc(dietPlanMeals.mealType));
      approvedMealsToday = meals.map((m) => ({
        mealType: m.mealType,
        foodName: m.foodName,
        kcal: m.kcal,
        protein: m.protein,
      }));
    }

    // Recovery from last 4 days of sets
    const since = new Date(Date.now() - 4 * 86400000);
    const setRows = await tx
      .select({
        exerciseName: workoutSets.exerciseName,
        musclePrimary: exercises.musclePrimary,
        muscleSecondary: exercises.muscleSecondary,
        weightKg: workoutSets.weightKg,
        reps: workoutSets.reps,
        rpe: workoutSets.rpe,
        at: workoutSessions.createdAt,
      })
      .from(workoutSets)
      .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
      .leftJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
      .where(and(eq(workoutSessions.memberId, memberId), gte(workoutSessions.createdAt, since)));

    const logged: LoggedSet[] = setRows.map((s) => ({
      exerciseName: s.exerciseName,
      musclePrimary: s.musclePrimary ?? "other",
      muscleSecondary: s.muscleSecondary,
      weightKg: Number(s.weightKg),
      reps: s.reps,
      rpe: s.rpe,
      hoursAgo: Math.max(0, (Date.now() - s.at.getTime()) / 3600000),
    }));
    const recovery = muscleRecovery(logged);
    const avgRecovery = recovery.reduce((a, r) => a + r.recoveredPct, 0) / Math.max(1, recovery.length);
    const readiness = readinessScore({ avgRecoveryPct: avgRecovery });

    // Today's workout from goal (or default 4-day)
    const poolRows = await tx.select().from(exercises);
    const pool = poolRows.map((e) => ({
      name: e.name,
      musclePrimary: e.musclePrimary,
      muscleSecondary: e.muscleSecondary ?? undefined,
      equipment: e.equipment,
      difficulty: e.difficulty,
    }));
    const plan = generateWorkoutPlan(goal?.daysPerWeek ?? 4, goal?.equipment ?? "gym", pool);
    const weekday = new Date(`${today}T00:00:00`).getDay();
    const dayIdx = (weekday + 6) % 7;
    const todays = plan[dayIdx % plan.length] ?? null;

    const metrics = await tx
      .select({ date: bodyMetrics.date, weightKg: bodyMetrics.weightKg })
      .from(bodyMetrics)
      .where(eq(bodyMetrics.memberId, memberId))
      .orderBy(desc(bodyMetrics.date))
      .limit(10);

    const prs = await tx
      .select({ name: workoutSets.exerciseName })
      .from(workoutSets)
      .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
      .where(and(eq(workoutSessions.memberId, memberId), eq(workoutSets.isPr, true)))
      .orderBy(desc(workoutSessions.createdAt))
      .limit(5);

    return {
      goal: goal ?? null,
      target: target ?? null,
      todayKcal: todayLogs.reduce((a, l) => a + l.kcal, 0),
      todayProtein: todayLogs.reduce((a, l) => a + Number(l.protein), 0),
      todayMeals: todayLogs.map((l) => ({ label: l.label, kcal: l.kcal, protein: l.protein })),
      approvedMealsToday,
      draftPlanId: draft?.id ?? null,
      recovery: recovery.map((r) => ({ muscle: r.muscle, recoveredPct: r.recoveredPct })),
      readiness,
      todayWorkout: todays
        ? { title: todays.title, exercises: todays.exercises.map((e) => ({ name: e.name, musclePrimary: e.musclePrimary })) }
        : null,
      metrics: metrics.reverse(),
      recentPrs: prs.map((p) => p.name),
    };
  });
}

export async function searchFoods(gymId: string, query: string) {
  await ensureSeeds(gymId);
  const q = query.trim();
  if (q.length < 2) return [];
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: foods.id,
        name: foods.name,
        kcal: foods.kcal,
        protein: foods.protein,
        servingUnit: foods.servingUnit,
        category: foods.category,
      })
      .from(foods)
      .where(ilike(foods.name, `%${q}%`))
      .limit(8);
  });
}

export async function logFood(
  gymId: string,
  memberId: string,
  input: { label: string; qty: number; source: string }
): Promise<void> {
  await ensureSeeds(gymId);
  await withTenant(gymId, async (tx) => {
    const [match] = await tx
      .select()
      .from(foods)
      .where(ilike(foods.name, `%${input.label.trim()}%`))
      .limit(1);

    const qty = Math.max(0.25, Math.min(10, input.qty || 1));
    await tx.insert(foodLogs).values({
      memberId,
      foodId: match?.id ?? null,
      label: match?.name ?? input.label.trim(),
      qty: qty.toFixed(2),
      kcal: match ? Math.round(match.kcal * qty) : Math.round(150 * qty),
      protein: match ? (Number(match.protein) * qty).toFixed(2) : (5 * qty).toFixed(2),
      source: input.source,
    });
  });
}

function dietAllowed(dietType: string, foodDiet: string): boolean {
  if (dietType === "nonveg") return true;
  if (dietType === "egg") return foodDiet !== "nonveg";
  if (dietType === "vegan" || dietType === "jain") return foodDiet === "vegan" || (dietType === "jain" && foodDiet === "veg");
  return foodDiet === "veg" || foodDiet === "vegan";
}

export async function generateDietPlan(
  gymId: string,
  memberId: string
): Promise<{ planId: string }> {
  await ensureSeeds(gymId);
  return withTenant(gymId, async (tx) => {
    const [goal] = await tx
      .select()
      .from(memberGoals)
      .where(eq(memberGoals.memberId, memberId))
      .limit(1);
    const [target] = await tx
      .select()
      .from(nutritionTargets)
      .where(eq(nutritionTargets.memberId, memberId))
      .orderBy(desc(nutritionTargets.validFrom))
      .limit(1);

    const dailyKcal = target?.calories ?? 2000;
    const dietType = goal?.dietType ?? "veg";
    const allFoods = await tx.select().from(foods);
    const allowed = allFoods.filter((f) => dietAllowed(dietType, f.dietType));
    if (allowed.length === 0) throw new CoachingError("No foods available for this diet type");

    // Monday of this week
    const now = new Date(`${todayIST()}T00:00:00`);
    const dayIdx = (now.getDay() + 6) % 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - dayIdx);
    const weekStart = monday.toISOString().slice(0, 10);

    const [plan] = await tx
      .insert(dietPlans)
      .values({ memberId, weekStart, status: "draft", approvalMode: "approve_first" })
      .returning({ id: dietPlans.id });

    const slots: { mealType: string; category: string; share: number }[] = [
      { mealType: "breakfast", category: "breakfast", share: 0.25 },
      { mealType: "lunch", category: "lunch", share: 0.35 },
      { mealType: "snack", category: "snack", share: 0.1 },
      { mealType: "dinner", category: "dinner", share: 0.3 },
    ];

    const rows: (typeof dietPlanMeals.$inferInsert)[] = [];
    for (let day = 0; day < 7; day++) {
      for (const slot of slots) {
        const pool = allowed.filter((f) => f.category === slot.category);
        const fallback = allowed;
        const choices = pool.length ? pool : fallback;
        const pick = choices[(day * 3 + slot.mealType.length) % choices.length];
        const mealKcal = Math.round(dailyKcal * slot.share);
        const qty = Math.max(0.5, Math.min(3, Math.round((mealKcal / Math.max(1, pick.kcal)) * 2) / 2));
        rows.push({
          planId: plan.id,
          dayIndex: day,
          mealType: slot.mealType,
          foodName: pick.name,
          foodId: pick.id,
          qty: qty.toFixed(2),
          kcal: Math.round(pick.kcal * qty),
          protein: (Number(pick.protein) * qty).toFixed(2),
        });
      }
    }
    await tx.insert(dietPlanMeals).values(rows);
    return { planId: plan.id };
  });
}

export async function setDietPlanStatus(
  gymId: string,
  planId: string,
  status: "approved" | "rejected"
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.update(dietPlans).set({ status }).where(eq(dietPlans.id, planId));
  });
}

export async function logWorkoutSet(
  gymId: string,
  memberId: string,
  input: { exerciseName: string; weightKg: number; reps: number; rpe?: number }
): Promise<{ isPr: boolean; sessionId: string; suggestion: string }> {
  await ensureSeeds(gymId);
  return withTenant(gymId, async (tx) => {
    const seed = EXERCISES_SEED.find(
      (e) => e.name.toLowerCase() === input.exerciseName.trim().toLowerCase()
    );
    let exerciseId: string | null = null;
    if (seed) {
      const [row] = await tx
        .select({ id: exercises.id })
        .from(exercises)
        .where(eq(exercises.name, seed.name))
        .limit(1);
      exerciseId = row?.id ?? null;
    }

    const today = todayIST();
    let [session] = await tx
      .select()
      .from(workoutSessions)
      .where(and(eq(workoutSessions.memberId, memberId), eq(workoutSessions.date, today)))
      .limit(1);

    if (!session) {
      [session] = await tx
        .insert(workoutSessions)
        .values({ memberId, date: today, title: "Workout" })
        .returning();
    }

    const [countRow] = await tx
      .select({ n: count() })
      .from(workoutSets)
      .where(eq(workoutSets.sessionId, session.id));

    // PR: heavier than every previous set of this exercise
    let isPr = false;
    if (input.weightKg > 0) {
      const prev = exerciseId
        ? await tx
            .select({ w: workoutSets.weightKg })
            .from(workoutSets)
            .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
            .where(and(eq(workoutSessions.memberId, memberId), eq(workoutSets.exerciseId, exerciseId)))
        : [];
      isPr = prev.every((p) => Number(p.w) < input.weightKg);
    }

    await tx.insert(workoutSets).values({
      sessionId: session.id,
      exerciseId,
      exerciseName: input.exerciseName.trim(),
      setNo: Number(countRow?.n ?? 0) + 1,
      weightKg: input.weightKg.toFixed(2),
      reps: input.reps,
      rpe: input.rpe ?? null,
      isPr,
    });

    // Progressive overload suggestion (W6, double-progression)
    let suggestion: string;
    if (isPr) suggestion = `${input.exerciseName} par naya PR! Agli baar same weight par reps badhao, phir +2.5 kg.`;
    else if (input.reps >= 12 && (input.rpe ?? 7) <= 8)
      suggestion = `Top reps hit — agli baar weight +2.5 kg karo.`;
    else if ((input.rpe ?? 7) >= 9) suggestion = `RPE high hai — weight same rakho ya deload socho.`;
    else suggestion = `Good set — next session reps/weight thoda badhao.`;

    return { isPr, sessionId: session.id, suggestion };
  });
}

export async function recordMetric(
  gymId: string,
  memberId: string,
  input: { weightKg?: number; waistCm?: number; chestCm?: number; armsCm?: number; thighsCm?: number }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.insert(bodyMetrics).values({
      memberId,
      date: todayIST(),
      weightKg: input.weightKg?.toString() ?? null,
      waistCm: input.waistCm?.toString() ?? null,
      chestCm: input.chestCm?.toString() ?? null,
      armsCm: input.armsCm?.toString() ?? null,
      thighsCm: input.thighsCm?.toString() ?? null,
    });
  });
}

/**
 * Self-signup join (M16/U1): member ne gym code daala → user us gym se
 * link + member record ban jata hai (trial status, koi plan nahi).
 */
export async function joinGymForUser(
  userId: string,
  userName: string,
  code: string
): Promise<{ gymId: string; memberId: string }> {
  const gymId = await findGymIdByCode(code);
  if (!gymId) throw new CoachingError("Invalid gym code. Gym se sahi code lo.");

  return withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ id: members.id })
      .from(members)
      .where(eq(members.userId, userId))
      .limit(1);
    if (existing) return { gymId, memberId: existing.id };
    await tx.update(users).set({ gymId }).where(eq(users.id, userId));

    const [countRow] = await tx.select({ n: count() }).from(members);
    const memberCode = `FRK-${String(Number(countRow?.n ?? 0) + 1).padStart(4, "0")}`;

    const [member] = await tx
      .insert(members)
      .values({
        userId,
        gymId,
        memberCode,
        status: "trial",
        joinedOn: todayIST(),
        source: "self-signup",
      })
      .returning({ id: members.id });

    void userName;
    return { gymId, memberId: member.id };
  });
}

/**
 * Adaptive TDEE (N8): weekly auto-adjust from logged intake + weight trend.
 * Returns the new target, or null when logging is too sparse (<60%).
 */
export async function applyAdaptiveTdee(
  gymId: string,
  memberId: string
): Promise<{ adjusted: boolean; calories: number; reason: string }> {
  return withTenant(gymId, async (tx) => {
    const [target] = await tx
      .select()
      .from(nutritionTargets)
      .where(eq(nutritionTargets.memberId, memberId))
      .orderBy(desc(nutritionTargets.validFrom))
      .limit(1);
    if (!target) throw new CoachingError("Pehle onboarding karo — target set karo");

    const since = new Date(Date.now() - 14 * 86400000);
    const logs = await tx
      .select({ kcal: foodLogs.kcal, loggedAt: foodLogs.loggedAt })
      .from(foodLogs)
      .where(and(eq(foodLogs.memberId, memberId), gte(foodLogs.loggedAt, since)));

    // Days with logging (IST dates)
    const byDay = new Map<string, number>();
    for (const l of logs) {
      const day = l.loggedAt.toISOString().slice(0, 10);
      byDay.set(day, (byDay.get(day) ?? 0) + l.kcal);
    }
    const loggedDays = [...byDay.values()].filter((v) => v > 0);
    const loggingPct = loggedDays.length / 14;
    if (loggingPct < 0.6 || loggedDays.length === 0) {
      return {
        adjusted: false,
        calories: target.calories,
        reason: "Logging kam hai (<60% din) — pehle roz khana log karo, phir adjust hoga.",
      };
    }
    const avgIn = Math.round(loggedDays.reduce((a, b) => a + b, 0) / loggedDays.length);

    const since14 = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
    const metrics = await tx
      .select({ date: bodyMetrics.date, weightKg: bodyMetrics.weightKg })
      .from(bodyMetrics)
      .where(and(eq(bodyMetrics.memberId, memberId), gte(bodyMetrics.date, since14)))
      .orderBy(asc(bodyMetrics.date));

    void metrics;
    const [goal] = await tx
      .select()
      .from(memberGoals)
      .where(eq(memberGoals.memberId, memberId))
      .limit(1);

    // Weight trend: latest vs oldest in window → per-week change
    const weights = metrics.filter((m) => m.weightKg).map((m) => Number(m.weightKg));
    const trendPerWeek =
      weights.length >= 2
        ? (weights[weights.length - 1] - weights[0]) / Math.max(0.5, weights.length / 7)
        : 0;

    const { adaptiveTdee } = await import("./nutrition");
    const result = adaptiveTdee({
      currentTarget: target.calories,
      avgKcalIn: avgIn,
      weightTrendKgPerWeek: trendPerWeek,
      goal: (goal?.goal ?? "maintain") as Goal,
      loggingPct,
    });

    if (!result.adjusted) {
      return { adjusted: false, calories: target.calories, reason: result.reason };
    }

    await tx.insert(nutritionTargets).values({
      memberId,
      bmr: target.bmr,
      tdee: target.tdee,
      calories: result.calories,
      proteinG: target.proteinG,
      carbsG: target.carbsG,
      fatG: target.fatG,
      fibreG: target.fibreG,
      waterL: target.waterL,
      method: "adaptive",
      validFrom: todayIST(),
    });

    return { adjusted: true, calories: result.calories, reason: result.reason };
  });
}
