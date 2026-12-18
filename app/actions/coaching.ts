"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import {
  addWater,
  applyAdaptiveTdee,
  CoachingError,
  generateDietPlan,
  logAiFoodItems,
  logCustomFood,
  logFood,
  logWorkoutSet,
  recordMetric,
  saveOnboarding,
  searchFoods,
  setDietPlanStatus,
  swapDietMeal,
  type OnboardingInput,
} from "@/lib/os/coaching";

type Result = {
  ok: boolean;
  error?: string;
  isPr?: boolean;
  suggestion?: string;
  calories?: number;
  foodName?: string;
  glasses?: number;
};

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

function refreshMemberViews() {
  for (const p of [
    "/dashboard",
    "/member/dashboard",
    "/member/diet",
    "/member/workout",
    "/member/progress",
    "/member/onboarding",
    "/member/notifications",
    "/member/chat",
    "/member/classes",
    "/member/challenges",
    "/member/community",
    "/member/inbox",
    "/member/workout/library",
    "/member/ai-coach",
    "/member/wellness",
    "/member/wearables",
  ]) {
    revalidatePath(p);
  }
}

const onboardingSchema = z.object({
  goal: z.enum(["fat_loss", "fat_loss_aggressive", "maintain", "lean_gain", "bulk", "recomp", "endurance"]),
  sex: z.enum(["male", "female"]),
  age: z.coerce.number().int().min(10).max(100),
  heightCm: z.coerce.number().min(100).max(230),
  weightKg: z.coerce.number().min(30).max(300),
  targetWeightKg: z.coerce.number().min(30).max(300).optional(),
  bodyFatPct: z.coerce.number().min(3).max(60).optional(),
  activity: z.enum(["sedentary", "light", "moderate", "very", "extra"]),
  dietType: z.enum(["veg", "nonveg", "egg", "jain", "vegan"]),
  allergies: z.string().optional(),
  conditions: z.string().optional(),
  budget: z.coerce.number().min(0).optional(),
  daysPerWeek: z.coerce.number().int().min(2).max(6),
  equipment: z.enum(["gym", "home", "dumbbell", "bodyweight"]),
  experience: z.enum(["beginner", "intermediate", "advanced"]),
  injuries: z.string().max(300).optional(),
});

export async function saveOnboardingAction(input: OnboardingInput): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await saveOnboarding(ctx.gymId, ctx.memberId, parsed.data);
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Onboarding could not be saved. Please try again" };
  }
}

/** Start (or stop, programId=null) a signature workout program. */
export async function setActiveProgramAction(programId: string | null): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = z
    .object({ programId: z.string().min(1).max(64).nullable() })
    .safeParse({ programId });
  if (!parsed.success) return { ok: false, error: "Invalid program" };

  try {
    const { setActiveProgram } = await import("@/lib/os/coaching");
    await setActiveProgram(ctx.gymId, ctx.memberId, parsed.data.programId);
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Program could not be saved. Please try again" };
  }
}

/** Owner/trainer assigns (or clears) a member's signature program. */
export async function setMemberProgramAction(memberId: string, programId: string | null): Promise<Result> {
  const user = await requirePermission("training.assign");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z
    .object({
      memberId: z.string().uuid("Invalid member"),
      programId: z.string().min(1).max(64).nullable(),
    })
    .safeParse({ memberId, programId });
  if (!parsed.success) return { ok: false, error: "Invalid program" };

  try {
    const { setActiveProgram } = await import("@/lib/os/coaching");
    await setActiveProgram(user.gymId, parsed.data.memberId, parsed.data.programId);
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Program could not be assigned. Please try again" };
  }
}

/** Undo a mis-logged meal. */
export async function deleteFoodLogAction(logId: string): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.object({ logId: z.string().uuid() }).safeParse({ logId });
  if (!parsed.success) return { ok: false, error: "Invalid entry" };
  try {
    const { deleteFoodLog } = await import("@/lib/os/coaching");
    await deleteFoodLog(ctx.gymId, ctx.memberId, parsed.data.logId);
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not remove that entry" };
  }
}

/** Undo a mis-logged set. */
export async function deleteWorkoutSetAction(setId: string): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.object({ setId: z.string().uuid() }).safeParse({ setId });
  if (!parsed.success) return { ok: false, error: "Invalid entry" };
  try {
    const { deleteWorkoutSet } = await import("@/lib/os/coaching");
    await deleteWorkoutSet(ctx.gymId, ctx.memberId, parsed.data.setId);
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not remove that set" };
  }
}

/** Delete one day's body metric. */
export async function deleteBodyMetricAction(date: string): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse({ date });
  if (!parsed.success) return { ok: false, error: "Invalid date" };
  try {
    const { deleteBodyMetric } = await import("@/lib/os/coaching");
    await deleteBodyMetric(ctx.gymId, ctx.memberId, parsed.data.date);
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not remove that entry" };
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
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Food could not be logged. Please try again" };
  }
}

export async function logAiFoodAction(input: {
  items: { name: string; qty: number; kcal: number; protein: number }[];
  source: "photo" | "voice" | "text";
}): Promise<Result & { count?: number }> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = z
    .object({
      items: z
        .array(
          z.object({
            name: z.string().min(2).max(120),
            qty: z.coerce.number().min(0.25).max(10),
            kcal: z.coerce.number().min(0).max(3000),
            protein: z.coerce.number().min(0).max(300),
          })
        )
        .min(1)
        .max(12),
      source: z.enum(["photo", "voice", "text"]),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid food items" };

  try {
    const count = await logAiFoodItems(ctx.gymId, ctx.memberId, parsed.data.items, parsed.data.source);
    refreshMemberViews();
    return { ok: true, count };
  } catch {
    return { ok: false, error: "Food could not be logged. Please try again" };
  }
}

export async function applyAdaptiveTargetAction(): Promise<Result & { calories?: number }> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  try {
    const res = await applyAdaptiveTdee(ctx.gymId, ctx.memberId);
    refreshMemberViews();
    return { ok: true, calories: res.calories };
  } catch (error) {
    return fail(error, "Adaptive target could not be applied. Try again.");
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
  setType?: "normal" | "warmup" | "drop" | "superset";
}): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = z
    .object({
      exerciseName: z.string().min(2, "Please select an exercise"),
      weightKg: z.coerce.number().min(0).max(1000),
      reps: z.coerce.number().int().min(1).max(100),
      rpe: z.coerce.number().int().min(1).max(10).optional(),
      setType: z.enum(["normal", "warmup", "drop", "superset"]).default("normal"),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const res = await logWorkoutSet(ctx.gymId, ctx.memberId, parsed.data);
    refreshMemberViews();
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

  const parsed = z
    .object({
      weightKg: z.coerce.number().min(20).max(400).optional(),
      waistCm: z.coerce.number().min(30).max(250).optional(),
      chestCm: z.coerce.number().min(40).max(250).optional(),
      armsCm: z.coerce.number().min(10).max(100).optional(),
      thighsCm: z.coerce.number().min(20).max(150).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter valid measurements" };
  const data = parsed.data;
  if (data.weightKg == null && data.waistCm == null && data.chestCm == null && data.armsCm == null && data.thighsCm == null) {
    return { ok: false, error: "Enter at least one measurement" };
  }

  try {
    await recordMetric(ctx.gymId, ctx.memberId, data);
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Metric could not be saved. Please try again" };
  }
}

/** Add/remove glasses of water for today. */
export async function logWaterAction(delta: number): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.coerce.number().int().min(-30).max(30).safeParse(delta);
  if (!parsed.success) return { ok: false, error: "Invalid amount" };
  try {
    const glasses = await addWater(ctx.gymId, ctx.memberId, parsed.data);
    refreshMemberViews();
    return { ok: true, glasses };
  } catch {
    return { ok: false, error: "Water intake could not be saved. Please try again" };
  }
}

/** One-tap swap of a meal on the approved diet plan. */
export async function swapMealAction(mealId: string): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().uuid().safeParse(mealId);
  if (!parsed.success) return { ok: false, error: "Invalid meal" };
  try {
    const res = await swapDietMeal(ctx.gymId, ctx.memberId, parsed.data);
    refreshMemberViews();
    return { ok: true, foodName: res.foodName, suggestion: `${res.foodName} · ${res.kcal} kcal · ${Math.round(res.protein)} g protein` };
  } catch (error) {
    return fail(error, "Meal could not be swapped. Please try again");
  }
}

/** Log a custom recipe, barcode product or quick-add entry. */
export async function logCustomFoodAction(input: {
  label: string;
  qty: number;
  kcal: number;
  protein: number;
  source: "recipe" | "barcode" | "quick";
}): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z
    .object({
      label: z.string().trim().min(2, "Enter a food name").max(140),
      qty: z.coerce.number().min(0.25).max(20).default(1),
      kcal: z.coerce.number().min(1, "Calories must be above 0").max(3000),
      protein: z.coerce.number().min(0).max(300),
      source: z.enum(["recipe", "barcode", "quick"]),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid food entry" };
  try {
    await logCustomFood(ctx.gymId, ctx.memberId, parsed.data);
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Food could not be logged. Please try again" };
  }
}

/** Ask the trainer for a fresh 7-day draft plan (goes to the approval queue). */
export async function requestDietPlanAction(): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  try {
    await generateDietPlan(ctx.gymId, ctx.memberId);
    refreshMemberViews();
    revalidatePath("/owner/approvals");
    return { ok: true };
  } catch (error) {
    return fail(error, "Diet plan could not be generated. Please try again");
  }
}

export type BarcodeProduct = {
  name: string;
  brand: string;
  kcal: number;
  protein: number;
  servingLabel: string;
  basis: "per_100g" | "per_serving";
};

/** Look up a packaged food by barcode via Open Food Facts (server-side). */
export async function lookupBarcodeAction(code: string): Promise<{ ok: boolean; product?: BarcodeProduct; error?: string }> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const clean = code.replace(/\D/g, "");
  if (clean.length < 6 || clean.length > 14) return { ok: false, error: "Enter a valid 6-14 digit barcode" };
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${clean}.json`, {
      headers: { "User-Agent": "TheFreakGym/1.0 (member food log)" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, error: "Barcode lookup is unavailable right now" };
    const data = (await res.json()) as {
      status?: number;
      product?: {
        product_name?: string;
        brands?: string;
        serving_size?: string;
        serving_quantity?: number | string;
        nutriments?: Record<string, number | string | undefined>;
      };
    };
    const p = data.product;
    if (data.status !== 1 || !p) return { ok: false, error: "Product not found in the barcode database" };
    const n = p.nutriments ?? {};
    const num = (v: unknown) => {
      const x = Number(v);
      return Number.isFinite(x) ? x : 0;
    };
    const kcal100 = num(n["energy-kcal_100g"] ?? n["energy-kcal"] ?? n["energy-kcal_value"]);
    const prot100 = num(n.proteins_100g);
    const servingKcal = num(n["energy-kcal_serving"]);
    const servingProt = num(n.proteins_serving);
    let basis: BarcodeProduct["basis"] = "per_100g";
    let kcal = kcal100;
    let protein = prot100;
    let servingLabel = "per 100 g";
    if (servingKcal > 0) {
      basis = "per_serving";
      kcal = servingKcal;
      protein = servingProt;
      servingLabel = p.serving_size?.trim() || "per serving";
    }
    if (!(kcal > 0)) return { ok: false, error: "This product has no calorie data in the database" };
    return {
      ok: true,
      product: {
        name: p.product_name?.trim() || "Packaged food",
        brand: p.brands?.trim() || "",
        kcal: Math.round(kcal),
        protein: Math.round(protein * 10) / 10,
        servingLabel,
        basis,
      },
    };
  } catch {
    return { ok: false, error: "Could not reach the barcode database. Try again." };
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
    if (parsed.data.status === "approved") {
      const { notifyDietPlanApproved } = await import("@/lib/os/notifications");
      await notifyDietPlanApproved(user.gymId, parsed.data.memberId).catch(() => {});
    }
    revalidatePath(`/owner/members/${parsed.data.memberId}`);
    revalidatePath("/owner/approvals");
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Diet plan could not be updated. Please try again" };
  }
}

export async function joinGymAction(code: string): Promise<Result> {
  const user = await requireUser();
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z.string().min(8, "Enter a valid gym code").safeParse(code);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`gym-join:${user.id}`, 5, 15 * 60 * 1000)) {
    return { ok: false, error: "Too many attempts. Please wait a few minutes and try again" };
  }

  try {
    const { joinGymForUser } = await import("@/lib/os/coaching");
    await joinGymForUser(user.id, user.name, parsed.data);
    refreshMemberViews();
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
    refreshMemberViews();
    return { ok: true, calories: res.calories, suggestion: `Maintenance ${res.maintenance} kcal estimated` };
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
      weightUnit: z.enum(["kg", "lbs", "lb"]),
      language: z.enum(["en", "hi", "pa", "mr", "gu", "ta", "te", "bn"]),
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
        // Canonical unit "lb" is (readers isi ko dekhte are) - "lbs" ko normalize do.
        unitsJson: { weight: parsed.data.weightUnit === "lbs" ? "lb" : parsed.data.weightUnit, height: "cm" },
        language: parsed.data.language,
      })
      .where(eq(users.id, user.id));
    refreshMemberViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Preferences could not be saved. Please try again" };
  }
}

/* Form-check submissions (member saves AI result; owner reviews) ------- */

export async function saveFormCheckAction(input: {
  exercise: string;
  score: number | null;
  good: string[];
  fix: string[];
  safety: string | null;
}): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = z
    .object({
      exercise: z.string().min(2).max(120),
      score: z.coerce.number().int().min(1).max(10).nullable(),
      good: z.array(z.string().max(220)).max(6),
      fix: z.array(z.string().max(220)).max(6),
      safety: z.string().max(500).nullable(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid form-check result" };

  try {
    const { saveFormCheckSubmission } = await import("@/lib/os/form-checks");
    await saveFormCheckSubmission(ctx.gymId, ctx.memberId, parsed.data);
    return { ok: true };
  } catch {
    return { ok: false, error: "Form-check could not be saved. Please try again" };
  }
}

export async function reviewFormCheckAction(submissionId: string): Promise<Result> {
  const user = await requirePermission("training.assign");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z.string().uuid().safeParse(submissionId);
  if (!parsed.success) return { ok: false, error: "Invalid submission" };

  try {
    const { markFormCheckReviewed } = await import("@/lib/os/form-checks");
    await markFormCheckReviewed(user.gymId, parsed.data);
    revalidatePath("/owner/form-checks");
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not mark as reviewed. Please try again" };
  }
}
