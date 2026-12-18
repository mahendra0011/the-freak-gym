import { and, asc, count, desc, eq, gte, ilike, inArray, lte, ne, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  bodyMetrics,
  dietPlanMeals,
  dietPlans,
  exercises,
  foodLogs,
  foods,
  healthSamples,
  hydrationLogs,
  memberGoals,
  members,
  nutritionTargets,
  users,
  workoutSets,
  workoutSessions,
} from "@/lib/db/schema";
import { calculateTargets, oneRm, type ActivityLevel, type Goal, type Sex } from "./nutrition";
import { EXERCISES_SEED, FOODS_SEED } from "./seeds";
import {
  generateWorkoutPlan,
  muscleRecovery,
  readinessScore,
  SIGNATURE_PROGRAMS,
  type LoggedSet,
} from "./workout";
import { todayIST } from "./membership";
import { nextMemberCode } from "./members";

export class CoachingError extends Error {}

// Per-process cache: seed checks run two full-table name scans (~2s against
// a remote DB) on EVERY coaching page load. Seeds only grow on deploy
// (process restart clears this), so a 10-minute TTL is safe and saves ~20%
// of coaching load time.
const seedCheckedAt = new Map<string, number>();
const SEED_CHECK_TTL_MS = 10 * 60 * 1000;

export async function ensureSeeds(gymId: string): Promise<void> {
  const last = seedCheckedAt.get(gymId);
  if (last && Date.now() - last < SEED_CHECK_TTL_MS) return;
  await withTenant(gymId, async (tx) => {
    // Idempotent by name: insert only seed rows not already in the DB, so an
    // expanded library (seeds.ts) reaches existing gyms without duplicates.
    const existingFoods = await tx.select({ name: foods.name }).from(foods);
    const foodNames = new Set(existingFoods.map((r) => r.name.toLowerCase()));
    const missingFoods = FOODS_SEED.filter((f) => !foodNames.has(f.name.toLowerCase()));
    if (missingFoods.length > 0) {
      await tx.insert(foods).values(
        missingFoods.map((f) => ({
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

    const existingEx = await tx.select({ name: exercises.name }).from(exercises);
    const exNames = new Set(existingEx.map((r) => r.name.toLowerCase()));
    const missingEx = EXERCISES_SEED.filter((e) => !exNames.has(e.name.toLowerCase()));
    if (missingEx.length > 0) {
      await tx.insert(exercises).values(
        missingEx.map((e) => ({
          name: e.name,
          musclePrimary: e.musclePrimary,
          muscleSecondary: e.muscleSecondary ?? null,
          equipment: e.equipment,
          difficulty: e.difficulty,
        }))
      );
    }
  });
  seedCheckedAt.set(gymId, Date.now());
}

export async function findGymIdByCode(code: string): Promise<string | null> {  const clean = code.trim().toLowerCase();
  // Require the full displayed code (first 8 hex chars of the gym id) —
  // shorter prefixes are far too easy to brute-force online.
  if (clean.length < 8) return null;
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
  bodyFatPct?: number;
  injuries?: string;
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
    bodyFatPct: input.bodyFatPct,
    conditions: input.conditions,
  });

  await withTenant(gymId, async (tx) => {
    const [prevGoal] = await tx
      .select({
        allergies: memberGoals.allergies,
        conditions: memberGoals.conditions,
        dietType: memberGoals.dietType,
      })
      .from(memberGoals)
      .where(eq(memberGoals.memberId, memberId))
      .limit(1);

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
        bodyFatPct: input.bodyFatPct != null ? input.bodyFatPct.toString() : null,
        injuries: input.injuries?.trim() || null,
        daysPerWeek: input.daysPerWeek,
        equipment: input.equipment,
        experience: input.experience,
        sex: input.sex,
        ageYears: input.age,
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
          bodyFatPct: input.bodyFatPct != null ? input.bodyFatPct.toString() : null,
          injuries: input.injuries?.trim() || null,
          daysPerWeek: input.daysPerWeek,
          equipment: input.equipment,
          experience: input.experience,
          sex: input.sex,
          ageYears: input.age,
          updatedAt: new Date(),
        },
      });

    // If allergies/conditions/diet type changed, any previously approved
    // diet plan is stale and must stop being served as approved.
    if (
      prevGoal &&
      (prevGoal.allergies !== (input.allergies || null) ||
        prevGoal.conditions !== (input.conditions || null) ||
        prevGoal.dietType !== input.dietType)
    ) {
      await tx
        .update(dietPlans)
        .set({ status: "rejected" })
        .where(
          and(
            eq(dietPlans.memberId, memberId),
            eq(dietPlans.status, "approved")
          )
        );
    }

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
      method: targets.method,
    });

    // One body-metric row per day: replace today's instead of duplicating
    // on every onboarding re-save.
    await tx
      .delete(bodyMetrics)
      .where(and(eq(bodyMetrics.memberId, memberId), eq(bodyMetrics.date, todayIST())));
    await tx.insert(bodyMetrics).values({
      memberId,
      date: todayIST(),
      weightKg: input.weightKg.toString(),
    });
  });

  return { targetCalories: targets.targetCalories };
}

/** Start/stop a signature program for a member (drives today's workout). */
export async function setActiveProgram(
  gymId: string,
  memberId: string,
  programId: string | null
): Promise<void> {
  const preset = programId ? SIGNATURE_PROGRAMS.find((p) => p.id === programId) : null;
  if (programId && !preset) throw new Error("Unknown program");
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ id: memberGoals.id })
      .from(memberGoals)
      .where(eq(memberGoals.memberId, memberId))
      .limit(1);
    if (!existing) {
      if (!preset) return;
      await tx.insert(memberGoals).values({
        memberId,
        goal: preset.goal,
        daysPerWeek: preset.daysPerWeek,
        equipment: preset.equipment,
        activeProgram: preset.id,
      });
      return;
    }
    await tx
      .update(memberGoals)
      .set({ activeProgram: preset?.id ?? null, updatedAt: new Date() })
      .where(eq(memberGoals.memberId, memberId));
  });
}

export type CoachingView = {
  goal: (typeof memberGoals.$inferSelect) | null;
  target: (typeof nutritionTargets.$inferSelect) | null;
  todayKcal: number;
  todayProtein: number;
  todayMeals: { id: string; label: string; kcal: number; protein: string }[];
  approvedMealsToday: { mealType: string; foodName: string; kcal: number; protein: string }[];
  draftPlanId: string | null;
  recovery: { muscle: string; recoveredPct: number }[];
  readiness: number | null;
  todayWorkout: {
    title: string;
    exercises: {
      name: string;
      musclePrimary: string;
      muscleSecondary?: string;
      equipment: string;
      difficulty: string;
    }[];
  } | null;
  metrics: { date: string; weightKg: string | null }[];
  recentPrs: string[];
  waterGlasses: number;
  waterTargetMl: number;
  stepsToday: number | null;
};

export async function getCoaching(
  gymId: string,
  memberId: string
): Promise<CoachingView> {
  await ensureSeeds(gymId);
  const today = todayIST();

  return withTenant(gymId, async (tx) => {
    const dayStart = new Date(`${today}T00:00:00+05:30`);
    const dayEnd = new Date(dayStart.getTime() + 86400000);
    const since = new Date(Date.now() - 4 * 86400000);
    const weekdayNum = new Date(`${today}T00:00:00`).getDay();
    const dayIndex = (weekdayNum + 6) % 7; // Monday = 0

    // Previously 13 awaited queries one after another (~8s on a remote DB).
    // All reads are independent, so they are now pipelined in a single wave;
    // only the approved-plan meals depend on the plan row found above.
    const [
      [goal],
      [target],
      todayLogs,
      [approved],
      [draft],
      setRows,
      poolRows,
      metrics,
      prs,
      [waterRow],
      [stepRow],
    ] = await Promise.all([
      tx.select().from(memberGoals).where(eq(memberGoals.memberId, memberId)).limit(1),
      tx
        .select()
        .from(nutritionTargets)
        .where(eq(nutritionTargets.memberId, memberId))
        .orderBy(desc(nutritionTargets.validFrom), desc(nutritionTargets.createdAt))
        .limit(1),
      tx
        .select()
        .from(foodLogs)
        .where(and(eq(foodLogs.memberId, memberId), gte(foodLogs.loggedAt, dayStart), lte(foodLogs.loggedAt, dayEnd)))
        .orderBy(asc(foodLogs.loggedAt)),
      tx
        .select()
        .from(dietPlans)
        .where(and(eq(dietPlans.memberId, memberId), eq(dietPlans.status, "approved")))
        .orderBy(desc(dietPlans.createdAt))
        .limit(1),
      tx
        .select({ id: dietPlans.id })
        .from(dietPlans)
        .where(and(eq(dietPlans.memberId, memberId), eq(dietPlans.status, "draft")))
        .orderBy(desc(dietPlans.createdAt))
        .limit(1),
      // Recovery from last 4 days of sets
      tx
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
        .where(and(eq(workoutSessions.memberId, memberId), gte(workoutSessions.createdAt, since))),
      tx.select().from(exercises),
      tx
        .select({ date: bodyMetrics.date, weightKg: bodyMetrics.weightKg })
        .from(bodyMetrics)
        .where(eq(bodyMetrics.memberId, memberId))
        .orderBy(desc(bodyMetrics.date))
        .limit(10),
      tx
        .select({ name: workoutSets.exerciseName })
        .from(workoutSets)
        .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
        .where(and(eq(workoutSessions.memberId, memberId), eq(workoutSets.isPr, true)))
        .orderBy(desc(workoutSessions.createdAt))
        .limit(5),
      tx
        .select({ glasses: hydrationLogs.glasses })
        .from(hydrationLogs)
        .where(and(eq(hydrationLogs.memberId, memberId), eq(hydrationLogs.date, today)))
        .limit(1),
      tx
        .select({ steps: healthSamples.steps })
        .from(healthSamples)
        .where(and(eq(healthSamples.memberId, memberId), eq(healthSamples.date, today)))
        .orderBy(desc(healthSamples.createdAt))
        .limit(1),
    ]);

    let approvedMealsToday: CoachingView["approvedMealsToday"] = [];
    if (approved) {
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
    const readiness = logged.length > 0 ? readinessScore({ avgRecoveryPct: avgRecovery }) : null;

    // Today's workout from goal (or default 4-day)
    const pool = poolRows.map((e) => ({
      name: e.name,
      musclePrimary: e.musclePrimary,
      muscleSecondary: e.muscleSecondary ?? undefined,
      equipment: e.equipment,
      difficulty: e.difficulty,
    }));
    // Member-chosen signature program wins over the goal-derived split.
    const activePreset = goal?.activeProgram
      ? SIGNATURE_PROGRAMS.find((p) => p.id === goal.activeProgram)
      : undefined;
    const plan = activePreset
      ? generateWorkoutPlan(activePreset.daysPerWeek, activePreset.equipment, pool)
      : generateWorkoutPlan(goal?.daysPerWeek ?? 4, goal?.equipment ?? "gym", pool);
    const todays = plan[dayIndex % plan.length] ?? null;

    const waterTargetMl = Math.round(Number(target?.waterL ?? 2.5) * 1000);

    return {
      goal: goal ?? null,
      target: target ?? null,
      todayKcal: todayLogs.reduce((a, l) => a + l.kcal, 0),
      todayProtein: todayLogs.reduce((a, l) => a + Number(l.protein), 0),
      todayMeals: todayLogs.map((l) => ({ id: l.id, label: l.label, kcal: l.kcal, protein: l.protein })),
      approvedMealsToday,
      draftPlanId: draft?.id ?? null,
      recovery: recovery.map((r) => ({ muscle: r.muscle, recoveredPct: r.recoveredPct })),
      readiness,
      todayWorkout: todays
        ? {
            title: todays.title,
            exercises: todays.exercises.map((e) => ({
              name: e.name,
              musclePrimary: e.musclePrimary,
              muscleSecondary: e.muscleSecondary,
              equipment: e.equipment,
              difficulty: e.difficulty,
            })),
          }
        : null,
      metrics: metrics.reverse(),
      recentPrs: prs.map((p) => p.name),
      waterGlasses: waterRow?.glasses ?? 0,
      waterTargetMl,
      stepsToday: stepRow?.steps ?? null,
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

/* ------------------------------------------------------------------ */
/* Library & plan queries (owner + member screens)                     */
/* ------------------------------------------------------------------ */

export type FoodRow = {
  id: string;
  name: string;
  nameHi: string | null;
  category: string;
  servingUnit: string;
  kcal: number;
  protein: string;
  carb: string;
  fat: string;
  fibre: string;
  costEst: string | null;
  dietType: string;
  verified: boolean;
};

export async function listFoods(gymId: string, query?: string): Promise<FoodRow[]> {
  await ensureSeeds(gymId);
  const q = query?.trim() ?? "";
  return withTenant(gymId, async (tx) => {
    const base = tx
      .select({
        id: foods.id,
        name: foods.name,
        nameHi: foods.nameHi,
        category: foods.category,
        servingUnit: foods.servingUnit,
        kcal: foods.kcal,
        protein: foods.protein,
        carb: foods.carb,
        fat: foods.fat,
        fibre: foods.fibre,
        costEst: foods.costEst,
        dietType: foods.dietType,
        verified: foods.verified,
      })
      .from(foods);
    const rows = q.length >= 2
      ? await base.where(ilike(foods.name, `%${q}%`)).orderBy(asc(foods.name)).limit(200)
      : await base.orderBy(asc(foods.category), asc(foods.name)).limit(500);
    return rows;
  });
}

export type ExerciseRow = {
  id: string;
  name: string;
  musclePrimary: string;
  muscleSecondary: string | null;
  equipment: string;
  difficulty: string;
  videoUrl: string | null;
  instructions: string | null;
};

/** Update an exercise's coaching cue + demo video URL (owner library edit). */
export async function updateExerciseCues(
  gymId: string,
  exerciseId: string,
  input: { instructions?: string | null; videoUrl?: string | null }
): Promise<void> {
  await ensureSeeds(gymId);
  await withTenant(gymId, async (tx) => {
    await tx
      .update(exercises)
      .set({
        instructions: input.instructions?.trim() ? input.instructions.trim().slice(0, 2000) : null,
        videoUrl: input.videoUrl?.trim() ? input.videoUrl.trim().slice(0, 500) : null,
      })
      .where(eq(exercises.id, exerciseId));
  });
}

export async function listExercises(gymId: string): Promise<ExerciseRow[]> {
  await ensureSeeds(gymId);
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: exercises.id,
        name: exercises.name,
        musclePrimary: exercises.musclePrimary,
        muscleSecondary: exercises.muscleSecondary,
        equipment: exercises.equipment,
        difficulty: exercises.difficulty,
        videoUrl: exercises.videoUrl,
        instructions: exercises.instructions,
      })
      .from(exercises)
      .orderBy(asc(exercises.musclePrimary), asc(exercises.name));
  });
}

export type DietPlanRow = {
  id: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  weekStart: string;
  status: string;
  meals: number;
  kcal: number;
  createdAt: string;
};

export async function listDietPlans(gymId: string): Promise<DietPlanRow[]> {
  await ensureSeeds(gymId);
  return withTenant(gymId, async (tx) => {
    const plans = await tx
      .select({
        id: dietPlans.id,
        memberId: dietPlans.memberId,
        memberName: users.name,
        memberCode: members.memberCode,
        weekStart: dietPlans.weekStart,
        status: dietPlans.status,
        createdAt: dietPlans.createdAt,
      })
      .from(dietPlans)
      .innerJoin(members, eq(members.id, dietPlans.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.gymId, gymId))
      .orderBy(desc(dietPlans.createdAt))
      .limit(100);

    const totals = await tx
      .select({
        planId: dietPlanMeals.planId,
        meals: count(),
        kcal: sql<number>`coalesce(sum(${dietPlanMeals.kcal}), 0)`,
      })
      .from(dietPlanMeals)
      .groupBy(dietPlanMeals.planId);

    const byPlan = new Map(totals.map((t) => [t.planId, t]));
    return plans.map((p) => ({
      id: p.id,
      memberId: p.memberId,
      memberName: p.memberName,
      memberCode: p.memberCode,
      weekStart: p.weekStart,
      status: p.status,
      meals: Number(byPlan.get(p.id)?.meals ?? 0),
      kcal: Math.round(Number(byPlan.get(p.id)?.kcal ?? 0) / 7),
      createdAt: p.createdAt.toISOString(),
    }));
  });
}

export type MemberCoachingRow = {
  memberId: string;
  memberName: string;
  memberCode: string;
  goal: string | null;
  dietType: string | null;
  allergies: string | null;
  conditions: string | null;
  calories: number | null;
  proteinG: number | null;
  planStatus: string | null;
  activeProgram: string | null;
  updatedAt: string | null;
};

export async function listMemberCoaching(gymId: string): Promise<MemberCoachingRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        memberId: members.id,
        memberName: users.name,
        memberCode: members.memberCode,
        goal: memberGoals.goal,
        dietType: memberGoals.dietType,
        allergies: memberGoals.allergies,
        conditions: memberGoals.conditions,
        calories: nutritionTargets.calories,
        proteinG: nutritionTargets.proteinG,
        activeProgram: memberGoals.activeProgram,
        updatedAt: memberGoals.updatedAt,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .leftJoin(memberGoals, eq(memberGoals.memberId, members.id))
      .leftJoin(nutritionTargets, eq(nutritionTargets.memberId, members.id))
      .orderBy(desc(memberGoals.updatedAt), asc(users.name))
      .limit(200);

    const plans = await tx
      .select({ memberId: dietPlans.memberId, status: dietPlans.status })
      .from(dietPlans)
      .orderBy(desc(dietPlans.createdAt));

    const latestPlan = new Map<string, string>();
    for (const p of plans) if (!latestPlan.has(p.memberId)) latestPlan.set(p.memberId, p.status);

    const seen = new Set<string>();
    return rows
      .filter((r) => {
        if (seen.has(r.memberId)) return false;
        seen.add(r.memberId);
        return true;
      })
      .map((r) => ({
        memberId: r.memberId,
        memberName: r.memberName,
        memberCode: r.memberCode,
        goal: r.goal,
        dietType: r.dietType,
        allergies: r.allergies,
        conditions: r.conditions,
        calories: r.calories ?? null,
        proteinG: r.proteinG ?? null,
        planStatus: latestPlan.get(r.memberId) ?? null,
        activeProgram: r.activeProgram ?? null,
        updatedAt: r.updatedAt ? r.updatedAt.toISOString() : null,
      }));
  });
}

export type ActiveDietPlan = {
  id: string;
  status: string;
  weekStart: string;
  days: {
    dayIndex: number;
    meals: { id: string; mealType: string; foodName: string; foodId: string | null; qty: string; kcal: number; protein: string }[];
  }[];
};

export async function getActiveDietPlan(
  gymId: string,
  memberId: string
): Promise<ActiveDietPlan | null> {
  return withTenant(gymId, async (tx) => {
    const [plan] = await tx
      .select()
      .from(dietPlans)
      .where(and(eq(dietPlans.memberId, memberId), eq(dietPlans.status, "approved")))
      .orderBy(desc(dietPlans.createdAt))
      .limit(1);
    if (!plan) return null;
    const meals = await tx
      .select()
      .from(dietPlanMeals)
      .where(eq(dietPlanMeals.planId, plan.id))
      .orderBy(asc(dietPlanMeals.dayIndex), asc(dietPlanMeals.mealType));
    const days = Array.from({ length: 7 }, (_, dayIndex) => ({
      dayIndex,
      meals: meals
        .filter((m) => m.dayIndex === dayIndex)
        .map((m) => ({
          id: m.id,
          mealType: m.mealType,
          foodName: m.foodName,
          foodId: m.foodId,
          qty: m.qty,
          kcal: m.kcal,
          protein: m.protein,
        })),
    }));
    return { id: plan.id, status: plan.status, weekStart: plan.weekStart, days };
  });
}

export async function groceryList(
  gymId: string,
  planId: string
): Promise<{ foodName: string; qty: number; unit: string; cost: number }[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        foodName: dietPlanMeals.foodName,
        qty: dietPlanMeals.qty,
        servingUnit: foods.servingUnit,
        costEst: foods.costEst,
      })
      .from(dietPlanMeals)
      .leftJoin(foods, eq(foods.id, dietPlanMeals.foodId))
      .where(eq(dietPlanMeals.planId, planId));
    const map = new Map<string, { qty: number; unit: string; cost: number }>();
    for (const r of rows) {
      const key = r.foodName;
      const cur = map.get(key) ?? { qty: 0, unit: r.servingUnit ?? "portion", cost: 0 };
      cur.qty += Number(r.qty);
      cur.cost += Number(r.costEst ?? 0) * Number(r.qty);
      map.set(key, cur);
    }
    return Array.from(map, ([foodName, v]) => ({
      foodName,
      qty: Math.round(v.qty * 10) / 10,
      unit: v.unit,
      cost: Math.round(v.cost),
    })).sort((a, b) => a.foodName.localeCompare(b.foodName));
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

/** Log AI-estimated items (photo / voice) with their own kcal + protein. */
export async function logAiFoodItems(
  gymId: string,
  memberId: string,
  items: { name: string; qty: number; kcal: number; protein: number }[],
  source: "photo" | "voice" | "text"
): Promise<number> {
  if (items.length === 0) return 0;
  await ensureSeeds(gymId);
  return withTenant(gymId, async (tx) => {
    const matches = await tx.select({ id: foods.id, name: foods.name }).from(foods);
    const byName = new Map(matches.map((m) => [m.name.toLowerCase(), m.id]));

    const rows = items.slice(0, 12).map((i) => {
      const qty = Math.max(0.25, Math.min(10, i.qty || 1));
      const exact = byName.get(i.name.trim().toLowerCase());
      const fuzzy = exact
        ? exact
        : matches.find((m) => i.name.toLowerCase().includes(m.name.toLowerCase()))?.id ?? null;
      return {
        memberId,
        foodId: fuzzy,
        label: i.name.trim().slice(0, 120),
        qty: qty.toFixed(2),
        kcal: Math.max(0, Math.round(i.kcal * qty)),
        protein: Math.max(0, i.protein * qty).toFixed(2),
        source,
      };
    });
    await tx.insert(foodLogs).values(rows);
    return rows.length;
  });
}

function dietAllowed(dietType: string, foodDiet: string): boolean {
  if (dietType === "nonveg") return true;
  if (dietType === "egg") return foodDiet !== "nonveg";
  if (dietType === "vegan" || dietType === "jain") return foodDiet === "vegan" || (dietType === "jain" && foodDiet === "veg");
  return foodDiet === "veg" || foodDiet === "vegan";
}

const CONDITION_BLOCK: Record<string, string[]> = {
  diabetes: ["sugar", "jaggery", "sweet", "gulab", "halwa", "kheer", "mango", "jam"],
  prediabetes: ["sugar", "jaggery", "sweet", "gulab", "halwa", "kheer", "mango", "jam"],
  pcos: ["sugar", "jaggery", "sweet", "fried", "samosa"],
  thyroid: ["soya"],
  hypertension: ["pickle", "papad", "namkeen", "chips", "processed"],
  "high bp": ["pickle", "papad", "namkeen", "chips", "processed"],
  lactose: ["milk", "curd", "dahi", "paneer", "chaas", "whey", "lassi"],
  gluten: ["roti", "bread", "dalia", "suji", "maida", "oats", "pasta"],
  kidney: ["paneer", "soya", "rajma", "chole", "protein"],
  pregnancy: ["raw papaya", "unpasteurised"],
};

function foodHaystack(f: { name: string; nameHi?: string | null; tags?: unknown }): string {
  const tags = Array.isArray(f.tags) ? f.tags.join(" ") : JSON.stringify(f.tags ?? "");
  return `${f.name} ${f.nameHi ?? ""} ${tags}`.toLowerCase();
}

function conditionTokens(conditions: string | null | undefined): string[] {
  const text = (conditions ?? "").toLowerCase();
  const blocks: string[] = [];
  for (const [key, terms] of Object.entries(CONDITION_BLOCK)) {
    if (text.includes(key)) blocks.push(...terms);
  }
  return blocks;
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
      .orderBy(desc(nutritionTargets.validFrom), desc(nutritionTargets.createdAt))
      .limit(1);

    // Medical guardrail: without a profile we cannot safely personalise a plan.
    if (!goal) {
      throw new CoachingError(
        "Complete onboarding first (goal, diet type, allergies) — only then can a safe diet be built."
      );
    }

    const dailyKcal = Math.min(4500, Math.max(1200, target?.calories ?? 2000));
    const dailyProtein = Math.max(40, target?.proteinG ?? Math.round((dailyKcal * 0.25) / 4));
    const dietType = goal.dietType ?? "veg";
    const allergyTokens = (goal.allergies ?? "")
      .toLowerCase()
      .split(/[,;/]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);
    const blockedTerms = conditionTokens(goal.conditions);
    const budget = goal.budget && goal.budget > 0 ? goal.budget : null;

    const allFoods = await tx.select().from(foods);
    const allowed = allFoods.filter((f) => {
      if (!dietAllowed(dietType, f.dietType)) return false;
      const hay = foodHaystack(f);
      // Allergy HARD BLOCK — never allow a match, no fallback.
      if (allergyTokens.some((a) => hay.includes(a))) return false;
      // Condition-aware conservative block.
      if (blockedTerms.some((t) => hay.includes(t))) return false;
      return true;
    });
    if (allowed.length === 0) {
      throw new CoachingError(
        "No safe food found for this diet type/allergy combination. Ask the owner to update the food database."
      );
    }

    const proteinDensity = (f: (typeof allowed)[number]) =>
      Number(f.protein) / Math.max(1, f.kcal);
    const byProtein = [...allowed].sort((a, b) => proteinDensity(b) - proteinDensity(a));
    const proteinPicks = byProtein
      .filter((f) => Number(f.protein) >= 8 && dietAllowed(dietType, f.dietType))
      .slice(0, 12);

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

    // 5-slot skeleton: breakfast 25 / snack 10 / lunch 30 / post-workout 10 / dinner 25.
    const slots: { mealType: string; categories: string[]; share: number }[] = [
      { mealType: "breakfast", categories: ["breakfast"], share: 0.25 },
      { mealType: "snack", categories: ["snack", "drink"], share: 0.1 },
      { mealType: "lunch", categories: ["lunch"], share: 0.3 },
      { mealType: "post_workout", categories: ["snack", "drink", "breakfast"], share: 0.1 },
      { mealType: "dinner", categories: ["dinner"], share: 0.25 },
    ];

    const rows: (typeof dietPlanMeals.$inferInsert)[] = [];
    for (let day = 0; day < 7; day++) {
      let dayCost = 0;
      for (let s = 0; s < slots.length; s++) {
        const slot = slots[s];
        const pool = allowed.filter((f) => slot.categories.includes(f.category));
        const choices = pool.length ? pool : allowed;
        // Rotate through top protein-dense options for variety, not random.
        const top = choices
          .slice()
          .sort((a, b) => proteinDensity(b) - proteinDensity(a))
          .slice(0, Math.min(6, choices.length));
        const pick = top[(day + s) % top.length];
        const mealKcal = Math.round(dailyKcal * slot.share);
        const qty = Math.max(0.5, Math.min(4, Math.round((mealKcal / Math.max(1, pick.kcal)) * 2) / 2));
        const cost = Number(pick.costEst ?? 0) * qty;
        if (budget && dayCost + cost > budget * 1.35 && choices.length > 1) {
          const cheap = choices
            .slice()
            .sort((a, b) => Number(a.costEst ?? 0) - Number(b.costEst ?? 0))[0];
          if (cheap && cheap.id !== pick.id) {
            rows.push({
              planId: plan.id,
              dayIndex: day,
              mealType: slot.mealType,
              foodName: cheap.name,
              foodId: cheap.id,
              qty: qty.toFixed(2),
              kcal: Math.round(cheap.kcal * qty),
              protein: (Number(cheap.protein) * qty).toFixed(2),
            });
            dayCost += Number(cheap.costEst ?? 0) * qty;
            continue;
          }
        }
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
        dayCost += cost;

        // Protein anchor for main meals so the plan can hit its protein target.
        if ((slot.mealType === "lunch" || slot.mealType === "dinner") && proteinPicks.length > 0) {
          const side = proteinPicks[(day * 2 + s) % proteinPicks.length];
          const sideCost = Number(side.costEst ?? 0);
          const underBudget = !budget || dayCost + sideCost <= budget * 1.35;
          if (side.id !== pick.id && underBudget) {
            rows.push({
              planId: plan.id,
              dayIndex: day,
              mealType: slot.mealType,
              foodName: side.name,
              foodId: side.id,
              qty: "1.00",
              kcal: side.kcal,
              protein: Number(side.protein).toFixed(2),
            });
            dayCost += sideCost;
          }
        }
      }
    }
    void dailyProtein;
    await tx.insert(dietPlanMeals).values(rows);
    return { planId: plan.id };
  });
}

export type WorkoutHistoryRow = {
  sessionId: string;
  date: string;
  title: string;
  durationMin: number | null;
  sets: {
    id: string;
    exerciseName: string;
    weightKg: string;
    reps: number;
    rpe: number | null;
    isPr: boolean;
    setType: string;
  }[];
};

export async function listWorkoutHistory(
  gymId: string,
  memberId: string,
  limit = 12
): Promise<WorkoutHistoryRow[]> {
  return withTenant(gymId, async (tx) => {
    const sessions = await tx
      .select()
      .from(workoutSessions)
      .where(eq(workoutSessions.memberId, memberId))
      .orderBy(desc(workoutSessions.date))
      .limit(limit);
    if (sessions.length === 0) return [];
    const ids = sessions.map((s) => s.id);
    const sets = await tx
      .select()
      .from(workoutSets)
      .where(inArray(workoutSets.sessionId, ids))
      .orderBy(asc(workoutSets.setNo));
    return sessions.map((s) => ({
      sessionId: s.id,
      date: s.date,
      title: s.title,
      durationMin: s.durationMin,
      sets: sets
        .filter((w) => w.sessionId === s.id)
        .map((w) => ({
          id: w.id,
          exerciseName: w.exerciseName,
          weightKg: w.weightKg,
          reps: w.reps,
          rpe: w.rpe,
          isPr: w.isPr,
          setType: w.setType,
        })),
    }));
  });
}

/** Delete one of the member's own food-log entries (undo a mis-log). */
export async function deleteFoodLog(gymId: string, memberId: string, logId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx
      .delete(foodLogs)
      .where(and(eq(foodLogs.id, logId), eq(foodLogs.memberId, memberId)));
  });
}

/** Delete one logged set; removes the session too if it becomes empty. */
export async function deleteWorkoutSet(gymId: string, memberId: string, setId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [set] = await tx
      .select({ sessionId: workoutSets.sessionId })
      .from(workoutSets)
      .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
      .where(and(eq(workoutSets.id, setId), eq(workoutSessions.memberId, memberId)))
      .limit(1);
    if (!set) return;
    await tx.delete(workoutSets).where(eq(workoutSets.id, setId));
    const [remaining] = await tx
      .select({ id: workoutSets.id })
      .from(workoutSets)
      .where(eq(workoutSets.sessionId, set.sessionId))
      .limit(1);
    if (!remaining) {
      await tx.delete(workoutSessions).where(eq(workoutSessions.id, set.sessionId));
    }
  });
}

/** Delete one day's body metric entry. */
export async function deleteBodyMetric(gymId: string, memberId: string, date: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx
      .delete(bodyMetrics)
      .where(and(eq(bodyMetrics.memberId, memberId), eq(bodyMetrics.date, date)));
  });
}

export async function listMemberBodyMetrics(
  gymId: string,
  memberId: string
): Promise<{
  date: string;
  weightKg: string | null;
  waistCm: string | null;
  chestCm: string | null;
  armsCm: string | null;
  thighsCm: string | null;
}[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        date: bodyMetrics.date,
        weightKg: bodyMetrics.weightKg,
        waistCm: bodyMetrics.waistCm,
        chestCm: bodyMetrics.chestCm,
        armsCm: bodyMetrics.armsCm,
        thighsCm: bodyMetrics.thighsCm,
      })
      .from(bodyMetrics)
      .where(eq(bodyMetrics.memberId, memberId))
      .orderBy(asc(bodyMetrics.date))
      .limit(120);
    return rows;
  });
}

export async function setDietPlanStatus(
  gymId: string,
  planId: string,
  status: "approved" | "rejected"
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    // Tenant check: the plan's member must belong to this gym. Approving
    // also supersedes any previously approved plan for the member, and
    // rejecting the active plan must not silently resurrect an older one —
    // demote all other approved plans whenever status changes.
    const [plan] = await tx
      .select({ memberId: dietPlans.memberId })
      .from(dietPlans)
      .innerJoin(members, eq(members.id, dietPlans.memberId))
      .where(and(eq(dietPlans.id, planId), eq(members.gymId, gymId)))
      .limit(1);
    if (!plan) throw new CoachingError("Diet plan not found");

    if (status === "approved") {
      const [goal] = await tx
        .select({ allergies: memberGoals.allergies })
        .from(memberGoals)
        .where(eq(memberGoals.memberId, plan.memberId))
        .limit(1);
      const allergens = (goal?.allergies ?? "")
        .split(/[,;]/)
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean)
        .map((a) => a.replace(/s$/, ""));
      if (allergens.length > 0) {
        const meals = await tx
          .select({ foodName: dietPlanMeals.foodName })
          .from(dietPlanMeals)
          .where(eq(dietPlanMeals.planId, planId));
        const hit = meals.find((m) =>
          allergens.some((a) => m.foodName.toLowerCase().includes(a))
        );
        if (hit) {
          throw new CoachingError(
            `This plan contains ${hit.foodName}, which conflicts with the member's allergy list. Regenerate the plan first.`
          );
        }
      }
    }

    await tx
      .update(dietPlans)
      .set({ status: "rejected" })
      .where(
        and(
          eq(dietPlans.memberId, plan.memberId),
          eq(dietPlans.status, "approved"),
          sql`${dietPlans.id} <> ${planId}`
        )
      );
    await tx.update(dietPlans).set({ status }).where(eq(dietPlans.id, planId));
  });
}

export type SetType = "normal" | "warmup" | "drop" | "superset";

const SET_TYPES: SetType[] = ["normal", "warmup", "drop", "superset"];

export async function logWorkoutSet(
  gymId: string,
  memberId: string,
  input: { exerciseName: string; weightKg: number; reps: number; rpe?: number; setType?: string }
): Promise<{ isPr: boolean; sessionId: string; suggestion: string }> {
  await ensureSeeds(gymId);
  const setType: SetType = SET_TYPES.includes(input.setType as SetType) ? (input.setType as SetType) : "normal";
  const isWarmup = setType === "warmup";
  return withTenant(gymId, async (tx) => {
    const seed = EXERCISES_SEED.find(
      (e) => e.name.toLowerCase() === input.exerciseName.trim().toLowerCase()
    );
    const targetName = seed?.name ?? input.exerciseName.trim();
    const [row] = await tx
      .select({ id: exercises.id })
      .from(exercises)
      .where(ilike(exercises.name, targetName))
      .limit(1);
    const exerciseId: string | null = row?.id ?? null;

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

    // PR: heavier than every previous working set of this exercise.
    // Warm-up sets are never counted as PRs.
    let isPr = false;
    if (!isWarmup && input.weightKg > 0) {
      const prev = exerciseId
        ? await tx
            .select({ w: workoutSets.weightKg })
            .from(workoutSets)
            .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
            .where(
              and(
                eq(workoutSessions.memberId, memberId),
                eq(workoutSets.exerciseId, exerciseId),
                ne(workoutSets.setType, "warmup")
              )
            )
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
      setType,
    });

    // Progressive overload suggestion (W6, double-progression)
    let suggestion: string;
    if (isWarmup) suggestion = "Warm-up logged — not counted as a PR. Move to your working sets.";
    else if (isPr) suggestion = `${input.exerciseName} — new PR! Next time add reps at the same weight, then +2.5 kg.`;
    else if (input.reps >= 12 && (input.rpe ?? 7) <= 8)
      suggestion = `Top reps hit — try +2.5 kg next time.`;
    else if ((input.rpe ?? 7) >= 9) suggestion = `RPE is high — keep the same weight or consider a deload.`;
    else suggestion = `Good set — add a little reps/weight next session.`;

    return { isPr, sessionId: session.id, suggestion };
  });
}

export async function recordMetric(
  gymId: string,
  memberId: string,
  input: { weightKg?: number; waistCm?: number; chestCm?: number; armsCm?: number; thighsCm?: number }
): Promise<void> {
  const date = todayIST();
  const patch: Partial<typeof bodyMetrics.$inferInsert> = {};
  if (input.weightKg != null) patch.weightKg = input.weightKg.toString();
  if (input.waistCm != null) patch.waistCm = input.waistCm.toString();
  if (input.chestCm != null) patch.chestCm = input.chestCm.toString();
  if (input.armsCm != null) patch.armsCm = input.armsCm.toString();
  if (input.thighsCm != null) patch.thighsCm = input.thighsCm.toString();

  await withTenant(gymId, async (tx) => {
    // One body-metric row per day: merge into today's row (keeping saved
    // progress photos and fields not re-entered) instead of duplicating it.
    const [row] = await tx
      .select({ id: bodyMetrics.id })
      .from(bodyMetrics)
      .where(and(eq(bodyMetrics.memberId, memberId), eq(bodyMetrics.date, date)))
      .orderBy(desc(bodyMetrics.createdAt))
      .limit(1);
    if (row) {
      await tx.update(bodyMetrics).set(patch).where(eq(bodyMetrics.id, row.id));
    } else {
      await tx.insert(bodyMetrics).values({ memberId, date, ...patch });
    }
  });
}

/**
 * Self-signup join (M16/U1): member ne gym code daala → user us gym se
 * link + member record ban is (trial status, any plan not).
 */
export async function joinGymForUser(
  userId: string,
  userName: string,
  code: string
): Promise<{ gymId: string; memberId: string }> {
  const gymId = await findGymIdByCode(code);
  if (!gymId) throw new CoachingError("Invalid gym code. Please check the code shared by your gym.");

  return withTenant(gymId, async (tx) => {
    // Role-retention guard: only a plain member with no gym (or already this
    // gym) may link. An owner/staff of another gym must NEVER carry that
    // role into the target tenant.
    const [caller] = await tx
      .select({ role: users.role, gymId: users.gymId })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!caller) throw new CoachingError("Account not found. Please sign in again.");
    if (caller.role !== "member") {
      throw new CoachingError("This account already belongs to a gym. Ask your gym to invite you instead.");
    }
    if (caller.gymId && caller.gymId !== gymId) {
      throw new CoachingError("This account is already linked to a gym. Ask your gym to move you instead.");
    }
    const [existing] = await tx
      .select({ id: members.id })
      .from(members)
      .where(eq(members.userId, userId))
      .limit(1);
    if (existing) return { gymId, memberId: existing.id };
    await tx.update(users).set({ gymId, role: "member" }).where(eq(users.id, userId));

    // Same serialized sequence as staff-created members: count+1 collides
    // once codes have gaps (approved APP- applications, deleted members).
    const memberCode = await nextMemberCode(tx, gymId);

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


/* ------------------------------------------------------------------ */
/* Adaptive TDEE (P3)                                                  */
/* ------------------------------------------------------------------ */

export type AdaptiveTdeeView = {
  result: import("./tdee").AdaptiveTdeeResult;
  currentTarget: number | null;
  goal: string | null;
  sex: "male" | "female" | null;
};

function istDateOf(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export async function getAdaptiveTdee(
  gymId: string,
  memberId: string
): Promise<AdaptiveTdeeView> {
  const { adaptiveTdee } = await import("./tdee");
  return withTenant(gymId, async (tx) => {
    const since = new Date(Date.now() - 45 * 86400000);
    const [weightRows, logRows, goalRow, targetRow, genderRow] = await Promise.all([
      tx
        .select({ date: bodyMetrics.date, weightKg: bodyMetrics.weightKg })
        .from(bodyMetrics)
        .where(and(eq(bodyMetrics.memberId, memberId), gte(bodyMetrics.date, since.toISOString().slice(0, 10))))
        .orderBy(asc(bodyMetrics.date)),
      tx
        .select({ loggedAt: foodLogs.loggedAt, kcal: foodLogs.kcal })
        .from(foodLogs)
        .where(and(eq(foodLogs.memberId, memberId), gte(foodLogs.loggedAt, since))),
      tx.select().from(memberGoals).where(eq(memberGoals.memberId, memberId)).limit(1),
      tx.select().from(nutritionTargets).where(eq(nutritionTargets.memberId, memberId)).orderBy(desc(nutritionTargets.validFrom), desc(nutritionTargets.createdAt)).limit(1),
      tx
        .select({ gender: users.gender })
        .from(members)
        .innerJoin(users, eq(users.id, members.userId))
        .where(eq(members.id, memberId))
        .limit(1),
    ]);

    const weights = weightRows
      .filter((r) => r.weightKg != null)
      .map((r) => ({ date: r.date, weightKg: Number(r.weightKg) }));

    const byDay = new Map<string, number>();
    for (const r of logRows) {
      const key = istDateOf(r.loggedAt);
      byDay.set(key, (byDay.get(key) ?? 0) + Number(r.kcal));
    }
    const intake = Array.from(byDay.entries()).map(([date, kcal]) => ({ date, kcal }));

    const goal = goalRow[0]?.goal ?? null;
    const sex = genderRow[0]?.gender === "male" ? "male" : genderRow[0]?.gender === "female" ? "female" : null;
    const currentTarget = targetRow[0]?.calories ?? null;

    const result = adaptiveTdee({
      weights,
      intake,
      days: 21,
      sex,
      goal,
      currentTarget,
    });

    return { result, currentTarget, goal, sex };
  });
}

export async function applyAdaptiveTdee(
  gymId: string,
  memberId: string
): Promise<{ calories: number; maintenance: number }> {
  const { result } = await getAdaptiveTdee(gymId, memberId);
  if (result.status !== "ok" || result.maintenanceKcal == null || result.recommendedKcal == null) {
    throw new CoachingError(result.reason || "Not enough data for adaptive TDEE.");
  }
  const calories = result.recommendedKcal;
  const maintenance = result.maintenanceKcal;

  await withTenant(gymId, async (tx) => {
    const [target] = await tx
      .select()
      .from(nutritionTargets)
      .where(eq(nutritionTargets.memberId, memberId))
      .orderBy(desc(nutritionTargets.validFrom), desc(nutritionTargets.createdAt))
      .limit(1);
    if (!target) {
      throw new CoachingError("Complete onboarding first — a nutrition target adjusts only after that.");
    }
    const proteinG = target.proteinG;
    const fatG = Math.round((calories * 0.25) / 9);
    const carbsG = Math.max(0, Math.round((calories - proteinG * 4 - fatG * 9) / 4));
    await tx
      .update(nutritionTargets)
      .set({
        calories,
        tdee: maintenance,
        proteinG,
        carbsG,
        fatG,
        method: "adaptive",
        validFrom: todayIST(),
      })
      .where(eq(nutritionTargets.id, target.id));
    await tx
      .update(memberGoals)
      .set({ tdeeAdaptiveKcal: calories, tdeeCalcAt: new Date(), updatedAt: new Date() })
      .where(eq(memberGoals.memberId, memberId));
  });

  return { calories, maintenance };
}

export type AdaptiveEngineResult = {
  checked: boolean;
  changed: boolean;
  calories: number | null;
  maintenance: number | null;
  reason: string;
  calcAt: string | null;
  nextReviewOn: string | null;
};

/**
 * Adaptive TDEE engine: every 14 days it re-estimates maintenance from the
 * weight trend + logged intake and, when the plan is clearly off, updates the
 * target by at most one safe step. Called when the member opens Progress.
 */
export async function autoRecalculateAdaptiveTdee(gymId: string, memberId: string): Promise<AdaptiveEngineResult> {
  const { getTdeeEngineState } = await import("./wellness");
  const { addDaysISO } = await import("./wellnessDates");
  const state = await getTdeeEngineState(gymId, memberId);
  const today = todayIST();
  const due = !state.calcAt || !state.nextReviewOn || state.nextReviewOn <= today;
  if (!due) {
    return {
      checked: false,
      changed: false,
      calories: state.adaptiveKcal,
      maintenance: null,
      reason: "Next automatic review is due soon.",
      calcAt: state.calcAt ? state.calcAt.toISOString() : null,
      nextReviewOn: state.nextReviewOn,
    };
  }
  const view = await getAdaptiveTdee(gymId, memberId);
  const calcAt = new Date();
  const nextReviewOn = addDaysISO(today, 14);
  if (view.result.status !== "ok" || view.result.recommendedKcal == null || view.result.maintenanceKcal == null) {
    await withTenant(gymId, async (tx) => {
      await tx
        .update(memberGoals)
        .set({ tdeeCalcAt: calcAt, updatedAt: calcAt })
        .where(eq(memberGoals.memberId, memberId));
    });
    return {
      checked: true,
      changed: false,
      calories: view.currentTarget,
      maintenance: null,
      reason: view.result.reason || "Not enough data yet for an automatic adjustment.",
      calcAt: calcAt.toISOString(),
      nextReviewOn,
    };
  }
  const recommended = view.result.recommendedKcal;
  const maintenance = view.result.maintenanceKcal;
  if (view.currentTarget === recommended) {
    await withTenant(gymId, async (tx) => {
      await tx
        .update(memberGoals)
        .set({ tdeeAdaptiveKcal: recommended, tdeeCalcAt: calcAt, updatedAt: calcAt })
        .where(eq(memberGoals.memberId, memberId));
    });
    return {
      checked: true,
      changed: false,
      calories: recommended,
      maintenance,
      reason: "Your target already matches your estimated maintenance - no change needed.",
      calcAt: calcAt.toISOString(),
      nextReviewOn,
    };
  }
  await withTenant(gymId, async (tx) => {
    const [target] = await tx
      .select()
      .from(nutritionTargets)
      .where(eq(nutritionTargets.memberId, memberId))
      .orderBy(desc(nutritionTargets.validFrom), desc(nutritionTargets.createdAt))
      .limit(1);
    if (!target) return;
    const proteinG = target.proteinG;
    const fatG = Math.round((recommended * 0.25) / 9);
    const carbsG = Math.max(0, Math.round((recommended - proteinG * 4 - fatG * 9) / 4));
    await tx
      .update(nutritionTargets)
      .set({ calories: recommended, tdee: maintenance, proteinG, carbsG, fatG, method: "adaptive", validFrom: today })
      .where(eq(nutritionTargets.id, target.id));
    await tx
      .update(memberGoals)
      .set({ tdeeAdaptiveKcal: recommended, tdeeCalcAt: calcAt, updatedAt: calcAt })
      .where(eq(memberGoals.memberId, memberId));
  });
  return {
    checked: true,
    changed: true,
    calories: recommended,
    maintenance,
    reason: view.result.reason,
    calcAt: calcAt.toISOString(),
    nextReviewOn,
  };
}
/* ------------------------------------------------------------------ */
/* Member app extras: hydration, swaps, grocery, custom logs, photos  */
/* ------------------------------------------------------------------ */

/** Water intake today (1 glass = 250 ml). */
export async function getHydration(gymId: string, memberId: string): Promise<number> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ glasses: hydrationLogs.glasses })
      .from(hydrationLogs)
      .where(and(eq(hydrationLogs.memberId, memberId), eq(hydrationLogs.date, todayIST())))
      .limit(1);
    return row?.glasses ?? 0;
  });
}

/** Add/remove glasses of water for today; returns the new total. */
export async function addWater(gymId: string, memberId: string, delta: number): Promise<number> {
  const date = todayIST();
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ glasses: hydrationLogs.glasses })
      .from(hydrationLogs)
      .where(and(eq(hydrationLogs.memberId, memberId), eq(hydrationLogs.date, date)))
      .limit(1);
    const next = Math.max(0, Math.min(30, (row?.glasses ?? 0) + Math.trunc(delta)));
    await tx
      .insert(hydrationLogs)
      .values({ memberId, date, glasses: next })
      .onConflictDoUpdate({
        target: [hydrationLogs.memberId, hydrationLogs.date],
        set: { glasses: next, updatedAt: new Date() },
      });
    return next;
  });
}

/** Grocery list for one of the member's own diet plans. */
export async function getMemberGroceryList(
  gymId: string,
  memberId: string,
  planId: string
): Promise<{ foodName: string; qty: number; unit: string; cost: number }[]> {
  return withTenant(gymId, async (tx) => {
    const [plan] = await tx
      .select({ id: dietPlans.id })
      .from(dietPlans)
      .where(and(eq(dietPlans.id, planId), eq(dietPlans.memberId, memberId)))
      .limit(1);
    if (!plan) throw new CoachingError("Diet plan not found");

    const rows = await tx
      .select({
        foodName: dietPlanMeals.foodName,
        qty: dietPlanMeals.qty,
        servingUnit: foods.servingUnit,
        costEst: foods.costEst,
      })
      .from(dietPlanMeals)
      .leftJoin(foods, eq(foods.id, dietPlanMeals.foodId))
      .where(eq(dietPlanMeals.planId, planId));

    const map = new Map<string, { qty: number; unit: string; cost: number }>();
    for (const r of rows) {
      const cur = map.get(r.foodName) ?? { qty: 0, unit: r.servingUnit ?? "portion", cost: 0 };
      cur.qty += Number(r.qty);
      cur.cost += Number(r.costEst ?? 0) * Number(r.qty);
      map.set(r.foodName, cur);
    }
    return Array.from(map, ([foodName, v]) => ({
      foodName,
      qty: Math.round(v.qty * 10) / 10,
      unit: v.unit,
      cost: Math.round(v.cost),
    })).sort((a, b) => a.foodName.localeCompare(b.foodName));
  });
}

const MEAL_CATEGORIES: Record<string, string[]> = {
  breakfast: ["breakfast"],
  lunch: ["lunch"],
  snack: ["snack", "drink"],
  post_workout: ["snack", "drink", "breakfast"],
  dinner: ["dinner"],
};

/**
 * One-tap meal swap on the member's approved plan. Picks the next verified
 * food in the same meal category that passes diet-type / allergy / medical
 * filters, then rescales quantity to keep the meal's calories.
 */
export async function swapDietMeal(
  gymId: string,
  memberId: string,
  mealId: string
): Promise<{ foodName: string; qty: number; kcal: number; protein: number }> {
  await ensureSeeds(gymId);
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ meal: dietPlanMeals, planId: dietPlans.id })
      .from(dietPlanMeals)
      .innerJoin(dietPlans, eq(dietPlans.id, dietPlanMeals.planId))
      .where(
        and(
          eq(dietPlanMeals.id, mealId),
          eq(dietPlans.memberId, memberId),
          eq(dietPlans.status, "approved")
        )
      )
      .limit(1);
    if (!row) throw new CoachingError("Meal not found on your approved plan");

    const [goal] = await tx.select().from(memberGoals).where(eq(memberGoals.memberId, memberId)).limit(1);
    const dietType = goal?.dietType ?? "veg";
    const allergyTokens = (goal?.allergies ?? "")
      .toLowerCase()
      .split(/[,;/]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);
    const blockedTerms = conditionTokens(goal?.conditions);

    const allFoods = await tx.select().from(foods);
    const allowed = allFoods.filter((f) => {
      if (!dietAllowed(dietType, f.dietType)) return false;
      const hay = foodHaystack(f);
      if (allergyTokens.some((a) => hay.includes(a))) return false;
      if (blockedTerms.some((t) => hay.includes(t))) return false;
      return true;
    });

    const cats = MEAL_CATEGORIES[row.meal.mealType] ?? [row.meal.mealType];
    let candidates = allowed.filter((f) => cats.includes(f.category) && f.id !== row.meal.foodId);
    if (candidates.length === 0) candidates = allowed.filter((f) => f.id !== row.meal.foodId);
    if (candidates.length === 0) throw new CoachingError("No alternative food is available for this meal");

    // Avoid repeating foods already used elsewhere in the same plan.
    const usedRows = await tx
      .select({ foodId: dietPlanMeals.foodId })
      .from(dietPlanMeals)
      .where(eq(dietPlanMeals.planId, row.planId));
    const used = new Set(usedRows.map((u) => u.foodId).filter(Boolean));
    const fresh = candidates.filter((c) => !used.has(c.id));
    const pool = fresh.length > 0 ? fresh : candidates;
    const pick = pool[0]!;

    const targetKcal = Math.max(60, row.meal.kcal || pick.kcal);
    const qty = Math.max(0.5, Math.min(4, Math.round((targetKcal / Math.max(1, pick.kcal)) * 2) / 2));
    const kcal = Math.round(pick.kcal * qty);
    const protein = Number((Number(pick.protein) * qty).toFixed(2));

    await tx
      .update(dietPlanMeals)
      .set({
        foodId: pick.id,
        foodName: pick.name,
        qty: qty.toFixed(2),
        kcal,
        protein: protein.toFixed(2),
      })
      .where(eq(dietPlanMeals.id, mealId));

    return { foodName: pick.name, qty, kcal, protein };
  });
}

/** Log a custom recipe / barcode / quick-add entry with its own macros. */
export async function logCustomFood(
  gymId: string,
  memberId: string,
  input: { label: string; qty: number; kcal: number; protein: number; source: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const qty = Math.max(0.25, Math.min(20, input.qty || 1));
    await tx.insert(foodLogs).values({
      memberId,
      foodId: null,
      label: input.label.trim().slice(0, 140),
      qty: qty.toFixed(2),
      kcal: Math.max(0, Math.round(input.kcal * qty)),
      protein: Math.max(0, input.protein * qty).toFixed(2),
      source: input.source,
    });
  });
}

export type LastPerf = { weightKg: number; reps: number; rpe: number | null; date: string };

/** Most recent logged set for each exercise name (for "last session" hints). */
export async function listExerciseLastPerformance(
  gymId: string,
  memberId: string,
  names: string[]
): Promise<Record<string, LastPerf>> {
  const rows = await withTenant(gymId, async (tx) => {
    return tx
      .select({
        exerciseName: workoutSets.exerciseName,
        weightKg: workoutSets.weightKg,
        reps: workoutSets.reps,
        rpe: workoutSets.rpe,
        date: workoutSessions.date,
      })
      .from(workoutSets)
      .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
      .where(and(eq(workoutSessions.memberId, memberId), ne(workoutSets.setType, "warmup")))
      .orderBy(desc(workoutSessions.date), desc(workoutSets.setNo))
      .limit(400);
  });
  const wanted = new Set(names.map((n) => n.toLowerCase()));
  const out: Record<string, LastPerf> = {};
  for (const r of rows) {
    const key = r.exerciseName.toLowerCase();
    if (!wanted.has(key) || out[key]) continue;
    out[key] = { weightKg: Number(r.weightKg), reps: r.reps, rpe: r.rpe, date: r.date };
  }
  return out;
}

export type StrengthPr = {
  exerciseName: string;
  weightKg: number;
  reps: number;
  estimated1Rm: number;
  date: string;
  isPr: boolean;
};

/** Best set per exercise (by estimated 1RM) for strength graphs. */
export async function listStrengthPrs(gymId: string, memberId: string): Promise<StrengthPr[]> {
  const rows = await withTenant(gymId, async (tx) => {
    return tx
      .select({
        exerciseName: workoutSets.exerciseName,
        weightKg: workoutSets.weightKg,
        reps: workoutSets.reps,
        isPr: workoutSets.isPr,
        date: workoutSessions.date,
      })
      .from(workoutSets)
      .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
      .where(eq(workoutSessions.memberId, memberId))
      .orderBy(desc(workoutSessions.date))
      .limit(600);
  });
  const best = new Map<string, StrengthPr>();
  for (const r of rows) {
    const weightKg = Number(r.weightKg);
    if (weightKg <= 0 || r.reps <= 0) continue;
    const est = oneRm(weightKg, r.reps);
    const cur = best.get(r.exerciseName);
    if (!cur || est > cur.estimated1Rm) {
      best.set(r.exerciseName, {
        exerciseName: r.exerciseName,
        weightKg,
        reps: r.reps,
        estimated1Rm: est,
        date: r.date,
        isPr: r.isPr,
      });
    }
  }
  return Array.from(best.values())
    .sort((a, b) => b.estimated1Rm - a.estimated1Rm)
    .slice(0, 12);
}

export type ProgressPhoto = { url: string; kind: string; date: string };

/** Save/append a progress photo URL for today's body-metric row. */
export async function saveProgressPhoto(
  gymId: string,
  memberId: string,
  kind: "front" | "back" | "side",
  url: string
): Promise<void> {
  const date = todayIST();
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ id: bodyMetrics.id, photoUrls: bodyMetrics.photoUrls })
      .from(bodyMetrics)
      .where(and(eq(bodyMetrics.memberId, memberId), eq(bodyMetrics.date, date)))
      .limit(1);
    const existing = Array.isArray(row?.photoUrls) ? (row.photoUrls as ProgressPhoto[]) : [];
    const next = [...existing.filter((p) => p && p.kind !== kind), { url, kind, date }].slice(-12);
    if (row) {
      await tx.update(bodyMetrics).set({ photoUrls: next }).where(eq(bodyMetrics.id, row.id));
    } else {
      await tx.insert(bodyMetrics).values({ memberId, date, photoUrls: next });
    }
  });
}

/** All progress photos, oldest first (before -> after). */
export async function listProgressPhotos(gymId: string, memberId: string): Promise<ProgressPhoto[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({ date: bodyMetrics.date, photoUrls: bodyMetrics.photoUrls })
      .from(bodyMetrics)
      .where(eq(bodyMetrics.memberId, memberId))
      .orderBy(asc(bodyMetrics.date))
      .limit(120);
    const out: ProgressPhoto[] = [];
    for (const r of rows) {
      if (!Array.isArray(r.photoUrls)) continue;
      for (const p of r.photoUrls as ProgressPhoto[]) {
        if (p && typeof p.url === "string") out.push({ url: p.url, kind: p.kind ?? "front", date: p.date ?? r.date });
      }
    }
    return out;
  });
}
