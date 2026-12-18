import { and, desc, eq, gte } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  attendance,
  cardioSessions,
  exercises,
  foodLogs,
  memberGoals,
  nutritionTargets,
  workoutSessions,
  workoutSets,
} from "@/lib/db/schema";
import { todayIST } from "./membership";
import { detectWorkoutKind, gymSyncTargets, type DayKind, type GymSyncAdjustment, type MacroTargets } from "./gymSyncDiet";
import { adjustFastingTargets, getFastingPlan } from "./fasting";

export type DietSyncView = {
  date: string;
  hasBaseTarget: boolean;
  kind: DayKind;
  hasWorkout: boolean;
  workoutTitle: string | null;
  cardioKm: number;
  muscleGroups: string[];
  adjustment: GymSyncAdjustment;
  /** After fasting plan adjustment (if any). */
  final: { calories: number; proteinG: number; carbsG: number; fatG: number };
  fastingMode: string | null;
  fastingLabel: string | null;
  fastingNote: string | null;
  todayKcal: number;
  todayProtein: number;
  todayCarbs: number;
  todayFat: number;
};

/**
 * Today's gym-synced targets: base nutrition target adjusted for the type of
 * training done or logged today (leg day, rest day, cardio) and for any active
 * fasting plan.
 */
export async function getDietSyncView(gymId: string, memberId: string): Promise<DietSyncView> {
  const today = todayIST();
  const dayStart = new Date(`${today}T00:00:00+05:30`);
  const dayEnd = new Date(dayStart.getTime() + 86400000);

  return withTenant(gymId, async (tx) => {
    const [goal] = await tx.select().from(memberGoals).where(eq(memberGoals.memberId, memberId)).limit(1);
    const [target] = await tx
      .select()
      .from(nutritionTargets)
      .where(eq(nutritionTargets.memberId, memberId))
      .orderBy(desc(nutritionTargets.validFrom))
      .limit(1);

    const sessions = await tx
      .select({ id: workoutSessions.id, title: workoutSessions.title })
      .from(workoutSessions)
      .where(and(eq(workoutSessions.memberId, memberId), eq(workoutSessions.date, today)))
      .limit(5);

    const muscleRows = sessions.length
      ? await tx
          .selectDistinct({ muscle: exercises.musclePrimary })
          .from(workoutSets)
          .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
          .leftJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
          .where(and(eq(workoutSessions.memberId, memberId), eq(workoutSessions.date, today)))
      : [];

    const cardioRows = await tx
      .select({ distanceKm: cardioSessions.distanceKm })
      .from(cardioSessions)
      .where(and(eq(cardioSessions.memberId, memberId), eq(cardioSessions.date, today)));

    const [attRow] = await tx
      .select({ id: attendance.id })
      .from(attendance)
      .where(and(eq(attendance.memberId, memberId), gte(attendance.checkIn, dayStart)))
      .limit(1);

    const logs = await tx
      .select({ kcal: foodLogs.kcal, protein: foodLogs.protein })
      .from(foodLogs)
      .where(and(eq(foodLogs.memberId, memberId), gte(foodLogs.loggedAt, dayStart)));

    const cardioKm = Math.round(cardioRows.reduce((a, r) => a + Number(r.distanceKm), 0) * 100) / 100;
    const muscleGroups = muscleRows.map((r) => r.muscle).filter((m): m is string => Boolean(m));
    const hasWorkout = sessions.length > 0 || Boolean(attRow) || muscleGroups.length > 0;
    const kind = sessions.length > 0
      ? detectWorkoutKind({
          hasWorkout: true,
          muscleGroups,
          title: sessions.map((s) => s.title).join(" "),
          cardioKm,
        })
      : hasWorkout && muscleGroups.length > 0
        ? detectWorkoutKind({ hasWorkout: true, muscleGroups })
        : cardioKm > 0 && !hasWorkout
          ? "cardio"
          : hasWorkout
            ? "full"
            : "rest";

    const base: MacroTargets = {
      calories: target?.calories ?? 0,
      proteinG: target?.proteinG ?? 0,
      carbsG: target?.carbsG ?? 0,
      fatG: target?.fatG ?? 0,
    };
    const adjustment = gymSyncTargets(base, kind);

    let fasting = { calories: adjustment.targets.calories, proteinG: adjustment.targets.proteinG };
    let fastingNote: string | null = null;
    const mode = goal?.fastingMode ?? null;
    const plan = getFastingPlan(mode);
    if (plan && mode && mode !== "none" && adjustment.targets.calories > 0) {
      const adj = adjustFastingTargets(adjustment.targets, mode as "navratri" | "ekadashi" | "ramzan" | "karva_chauth");
      fasting = { calories: adj.calories, proteinG: adj.proteinG };
      fastingNote = adj.note;
    }

    // Rebalance carbs to absorb fasting calorie changes so the macro math adds up.
    const finalCalories = Math.max(0, Math.round(fasting.calories));
    const finalProtein = Math.max(0, Math.round(fasting.proteinG));
    const finalFat = adjustment.targets.fatG;
    const finalCarbs = finalCalories
      ? Math.max(0, Math.round((finalCalories - finalProtein * 4 - finalFat * 9) / 4))
      : adjustment.targets.carbsG;

    return {
      date: today,
      hasBaseTarget: Boolean(target && target.calories > 0),
      kind,
      hasWorkout,
      workoutTitle: sessions[0]?.title ?? null,
      cardioKm,
      muscleGroups,
      adjustment,
      final: { calories: finalCalories, proteinG: finalProtein, carbsG: finalCarbs, fatG: finalFat },
      fastingMode: plan ? plan.id : null,
      fastingLabel: plan?.label ?? null,
      fastingNote,
      todayKcal: Math.round(logs.reduce((a, l) => a + Number(l.kcal), 0)),
      todayProtein: Math.round(logs.reduce((a, l) => a + Number(l.protein), 0)),
      todayCarbs: 0,
      todayFat: 0,
    };
  });
}
