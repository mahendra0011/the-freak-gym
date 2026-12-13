"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import {
  CoachingError,
  generateDietPlan,
  logFood,
  logWorkoutSet,
  recordMetric,
  saveOnboarding,
  searchFoods,
  setDietPlanStatus,
  type OnboardingInput,
} from "@/lib/os/coaching";

type Result = { ok: boolean; error?: string; isPr?: boolean; suggestion?: string; calories?: number };

async function memberContext() {
  const user = await requireUser();
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet" } as const;
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { error: "Member record not found. Please complete onboarding" } as const;
  return { user, gymId: user.gymId, memberId } as const;
}

function fail(error: unknown, fallback: string): Result {
  return {
    ok: false,
    error: error instanceof CoachingError ? error.message : fallback,
  };
}

const onboardingSchema = z.object({
  goal: z.enum(["fat_loss", "fat_loss_aggressive", "maintain", "lean_gain", "bulk", "recomp"]),
  sex: z.enum(["male", "female"]),
  age: z.coerce.number().int().min(10).max(100),
  heightCm: z.coerce.number().min(100).max(230),
  weightKg: z.coerce.number().min(30).max(300),
  targetWeightKg: z.coerce.number().min(30).max(300).optional(),
  activity: z.enum(["sedentary", "light", "moderate", "very", "extra"]),
  dietType: z.enum(["veg", "nonveg", "egg", "jain", "vegan"]),
  allergies: z.string().optional(),
  conditions: z.string().optional(),
  budget: z.coerce.number().min(0).optional(),
  daysPerWeek: z.coerce.number().int().min(2).max(6),
  equipment: z.enum(["gym", "home", "dumbbell", "bodyweight"]),
  experience: z.enum(["beginner", "intermediate", "advanced"]),
});

export async function saveOnboardingAction(input: OnboardingInput): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await saveOnboarding(ctx.gymId, ctx.memberId, parsed.data);
    revalidatePath("/dashboard");
    return { ok: true };
  } catch {
    return { ok: false, error: "Onboarding could not be saved. Please try again" };
  }
}

export async function logFoodAction(input: {
  label: string;
  qty: number;
  source?: string;
}): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = z
    .object({
      label: z.string().min(2, "Enter a food name"),
      qty: z.coerce.number().min(0.25).max(10).default(1),
      source: z.enum(["search", "voice", "photo", "text", "barcode"]).default("search"),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await logFood(ctx.gymId, ctx.memberId, parsed.data);
    revalidatePath("/dashboard");
    return { ok: true };
  } catch {
    return { ok: false, error: "Food could not be logged. Please try again" };
  }
}

export async function searchFoodsAction(
  query: string
): Promise<{ id: string; name: string; kcal: number; protein: string; servingUnit: string }[]> {
  const ctx = await memberContext();
  if ("error" in ctx) return [];
  return searchFoods(ctx.gymId, query);
}

export async function logSetAction(input: {
  exerciseName: string;
  weightKg: number;
  reps: number;
  rpe?: number;
}): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = z
    .object({
      exerciseName: z.string().min(2, "Please select an exercise"),
      weightKg: z.coerce.number().min(0).max(1000),
      reps: z.coerce.number().int().min(1).max(100),
      rpe: z.coerce.number().int().min(1).max(10).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const res = await logWorkoutSet(ctx.gymId, ctx.memberId, parsed.data);
    revalidatePath("/dashboard");
    return { ok: true, isPr: res.isPr, suggestion: res.suggestion };
  } catch {
    return { ok: false, error: "Set could not be logged. Please try again" };
  }
}

export async function recordMetricAction(input: {
  weightKg?: number;
  waistCm?: number;
  chestCm?: number;
  armsCm?: number;
  thighsCm?: number;
}): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  try {
    await recordMetric(ctx.gymId, ctx.memberId, input);
    revalidatePath("/dashboard");
    return { ok: true };
  } catch {
    return { ok: false, error: "Metric could not be saved. Please try again" };
  }
}

/* Owner trainer tools ---------------------------------------------- */

export async function generateDietForMemberAction(memberId: string): Promise<Result> {  const user = await requirePermission("training.assign");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z.string().uuid().safeParse(memberId);
  if (!parsed.success) return { ok: false, error: "Invalid member" };

  try {
    await generateDietPlan(user.gymId, parsed.data);
    revalidatePath(`/owner/members/${parsed.data}`);
    return { ok: true };
  } catch (error) {
    return fail(error, "Diet plan could not be generated. Please try again");
  }
}

export async function approveDietAction(input: {
  planId: string;
  status: "approved" | "rejected";
  memberId: string;
}): Promise<Result> {
  const user = await requirePermission("training.assign");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z
    .object({
      planId: z.string().uuid(),
      status: z.enum(["approved", "rejected"]),
      memberId: z.string().uuid(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid details" };

  try {
    await setDietPlanStatus(user.gymId, parsed.data.planId, parsed.data.status);
    revalidatePath(`/owner/members/${parsed.data.memberId}`);
    revalidatePath("/dashboard");
    return { ok: true };
  } catch {
    return { ok: false, error: "Diet plan could not be updated. Please try again" };
  }
}

export async function joinGymAction(code: string): Promise<Result> {
  const user = await requireUser();
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z.string().min(6, "Enter a valid gym code").safeParse(code);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const { joinGymForUser } = await import("@/lib/os/coaching");
    await joinGymForUser(user.id, user.name, parsed.data);
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof CoachingError ? error.message : "Could not join the gym. Please try again",
    };
  }
}

export async function adaptiveTdeeAction(): Promise<Result & { reason?: string }> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  try {
    const { applyAdaptiveTdee } = await import("@/lib/os/coaching");
    const res = await applyAdaptiveTdee(ctx.gymId, ctx.memberId);
    revalidatePath("/dashboard");
    return { ok: true, calories: res.calories, suggestion: res.reason };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof CoachingError ? error.message : "Calories could not be adjusted. Please try again",
    };
  }
}

export async function updateMemberPrefsAction(input: {
  weightUnit: "kg" | "lbs";
  language: string;
}): Promise<Result> {
  const user = await requireUser();
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z
    .object({
      weightUnit: z.enum(["kg", "lbs"]),
      language: z.enum(["en", "hi", "hinglish"]),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid preferences" };

  try {
    const { getDb } = await import("@/lib/db/client");
    const { users } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const db = getDb();
    if (!db) return { ok: false, error: "Database is not configured yet" };
    await db
      .update(users)
      .set({
        unitsJson: { weight: parsed.data.weightUnit, height: "cm" },
        language: parsed.data.language,
      })
      .where(eq(users.id, user.id));
    revalidatePath("/dashboard");
    return { ok: true };
  } catch {
    return { ok: false, error: "Preferences could not be saved. Please try again" };
  }
}
