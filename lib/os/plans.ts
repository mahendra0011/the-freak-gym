import { and, asc, desc, eq } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { addonServices, coupons, membershipPlans } from "@/lib/db/schema";
import type { PlanValues } from "./plan-schema";

export type PlanRow = {
  id: string;
  name: string;
  type: string;
  durationDays: number;
  price: string;
  joiningFee: string;
  gstPercent: string;
  freezeDaysAllowed: number;
  bonusDays: number;
  active: boolean;
};

export async function listPlanRows(gymId: string): Promise<PlanRow[]> {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: membershipPlans.id,
        name: membershipPlans.name,
        type: membershipPlans.type,
        durationDays: membershipPlans.durationDays,
        price: membershipPlans.price,
        joiningFee: membershipPlans.joiningFee,
        gstPercent: membershipPlans.gstPercent,
        freezeDaysAllowed: membershipPlans.freezeDaysAllowed,
        bonusDays: membershipPlans.bonusDays,
        active: membershipPlans.active,
      })
      .from(membershipPlans)
      .orderBy(asc(membershipPlans.sortOrder), asc(membershipPlans.durationDays));
  });
}

export async function createPlan(
  gymId: string,
  input: PlanValues
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(membershipPlans)
      .values({
        gymId,
        name: input.name.trim(),
        type: input.type,
        durationDays: input.durationDays,
        price: input.price.toFixed(2),
        joiningFee: input.joiningFee.toFixed(2),
        gstPercent: input.gstPercent.toFixed(2),
        freezeDaysAllowed: input.freezeDaysAllowed,
        bonusDays: input.bonusDays,
      })
      .returning({ id: membershipPlans.id });
    return { id: row.id };
  });
}

export async function setPlanActive(  gymId: string,
  planId: string,
  active: boolean
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(membershipPlans)
      .set({ active })
      .where(and(eq(membershipPlans.id, planId), eq(membershipPlans.gymId, gymId)))
      .returning({ id: membershipPlans.id });
    if (!updated.length) throw new Error("Plan not found");
  });
}

/* ------------------------------------------------------------------ */
/* Add-on services (B3) & coupons (B4)                                 */
/* ------------------------------------------------------------------ */

export type AddonRow = { id: string; name: string; price: string; recurring: boolean };
export type CouponRow = {
  id: string;
  code: string;
  type: string;
  value: string;
  validTo: string | null;
  usageLimit: number | null;
};

export async function listAddons(gymId: string): Promise<AddonRow[]> {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: addonServices.id,
        name: addonServices.name,
        price: addonServices.price,
        recurring: addonServices.recurring,
      })
      .from(addonServices)
      .orderBy(asc(addonServices.name));
  });
}

export async function createAddon(
  gymId: string,
  input: { name: string; price: number; recurring: boolean }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(addonServices)
      .values({ gymId, name: input.name.trim(), price: input.price.toFixed(2), recurring: input.recurring })
      .returning({ id: addonServices.id });
    return { id: row.id };
  });
}

export async function listCoupons(gymId: string): Promise<CouponRow[]> {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: coupons.id,
        code: coupons.code,
        type: coupons.type,
        value: coupons.value,
        validTo: coupons.validTo,
        usageLimit: coupons.usageLimit,
      })
      .from(coupons)
      .orderBy(desc(coupons.createdAt));
  });
}

export async function createCoupon(
  gymId: string,
  input: { code: string; type: string; value: number; validTo?: string; usageLimit?: number }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [dup] = await tx
      .select({ id: coupons.id })
      .from(coupons)
      .where(and(eq(coupons.gymId, gymId), eq(coupons.code, input.code.trim().toUpperCase())))
      .limit(1);
    if (dup) throw new Error("This coupon code already exists");

    const [row] = await tx
      .insert(coupons)
      .values({
        gymId,
        code: input.code.trim().toUpperCase(),
        type: input.type,
        value: input.value.toFixed(2),
        validTo: input.validTo || null,
        usageLimit: input.usageLimit ?? null,
      })
      .returning({ id: coupons.id });
    return { id: row.id };
  });
}

export async function updatePlan(
  gymId: string,
  planId: string,
  input: PlanValues
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx
      .update(membershipPlans)
      .set({
        name: input.name.trim(),
        type: input.type,
        durationDays: input.durationDays,
        price: input.price.toFixed(2),
        joiningFee: input.joiningFee.toFixed(2),
        gstPercent: input.gstPercent.toFixed(2),
        freezeDaysAllowed: input.freezeDaysAllowed,
        bonusDays: input.bonusDays,
      })
      .where(and(eq(membershipPlans.id, planId), eq(membershipPlans.gymId, gymId)));
  });
}
