"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { PUBLIC_PLANS_TAG } from "@/lib/os/public-plans";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { createAddon, createCoupon, createPlan, setPlanActive, updatePlan } from "@/lib/os/plans";
import { planSchema, type PlanValues } from "@/lib/os/plan-schema";

type Result = { ok: boolean; error?: string };

export async function savePlanAction(input: PlanValues): Promise<Result> {
  const user = await requirePermission("plans.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) {
    return { ok: false, error: "Database is not configured yet. Please try again later." };
  }

  const parsed = planSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  try {
    if (parsed.data.id) {
      await updatePlan(user.gymId, parsed.data.id, parsed.data);
    } else {
      await createPlan(user.gymId, parsed.data);
    }
    revalidatePath("/owner/plans");
    revalidateTag(PUBLIC_PLANS_TAG, { expire: 0 });
    return { ok: true };
  } catch {
    return { ok: false, error: "Plan could not be saved. Please try again" };
  }
}

export async function togglePlanAction(
  planId: string,
  active: boolean
): Promise<Result> {
  const user = await requirePermission("plans.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) {
    return { ok: false, error: "Database is not configured yet. Please try again later." };
  }

  const parsed = z.string().uuid().safeParse(planId);
  if (!parsed.success) return { ok: false, error: "Invalid plan" };

  try {
    await setPlanActive(user.gymId, parsed.data, active);
    revalidatePath("/owner/plans");
    revalidateTag(PUBLIC_PLANS_TAG, { expire: 0 });
    return { ok: true };
  } catch {
    return { ok: false, error: "Plan could not be updated. Please try again" };
  }
}

export async function createAddonAction(input: {
  name: string;
  price: number;
  recurring: boolean;
}): Promise<Result> {
  const user = await requirePermission("plans.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z
    .object({
      name: z.string().min(2, "Enter service name"),
      price: z.coerce.number().min(0),
      recurring: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createAddon(user.gymId, parsed.data);
    revalidatePath("/owner/plans");
    return { ok: true };
  } catch {
    return { ok: false, error: "Add-on could not be saved. Please try again" };
  }
}

export async function createCouponAction(input: {
  code: string;
  type: string;
  value: number;
  validTo?: string;
  usageLimit?: number;
}): Promise<Result> {
  const user = await requirePermission("plans.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z
    .object({
      code: z.string().min(3, "Enter a coupon code"),
      type: z.enum(["percent", "flat", "free_days"]),
      value: z.coerce.number().positive("Value must be greater than 0"),
      validTo: z.string().optional(),
      usageLimit: z.coerce.number().int().min(1).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createCoupon(user.gymId, parsed.data);
    revalidatePath("/owner/plans");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Coupon could not be saved. Please try again",
    };
  }
}
