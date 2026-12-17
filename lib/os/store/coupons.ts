import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { withTenant, type Db } from "@/lib/db/client";
import { storeCoupons } from "@/lib/db/schema";
import { money, round2, StoreError, toNum } from "./core";

export type CouponInput = {
  id?: string;
  code: string;
  description?: string | null;
  discountType: "percent" | "amount";
  value: number;
  minOrderAmount?: number;
  maxDiscount?: number | null;
  usageLimit?: number | null;
  active?: boolean;
  endsAt?: string | null;
};

export type CouponRow = {
  id: string;
  code: string;
  description: string | null;
  discountType: "percent" | "amount";
  value: number;
  minOrderAmount: number;
  maxDiscount: number | null;
  usageLimit: number | null;
  usedCount: number;
  active: boolean;
  endsAt: string | null;
};

export async function listCoupons(gymId: string): Promise<CouponRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(storeCoupons)
      .where(and(eq(storeCoupons.gymId, gymId), isNull(storeCoupons.deletedAt)))
      .orderBy(asc(storeCoupons.code));
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      description: r.description,
      discountType: r.discountType === "amount" ? "amount" : "percent",
      value: toNum(r.value),
      minOrderAmount: toNum(r.minOrderAmount),
      maxDiscount: r.maxDiscount == null ? null : toNum(r.maxDiscount),
      usageLimit: r.usageLimit,
      usedCount: r.usedCount,
      active: r.active,
      endsAt: r.endsAt ? r.endsAt.toISOString() : null,
    }));
  });
}

export async function saveCoupon(gymId: string, input: CouponInput): Promise<{ id: string }> {
  const code = input.code?.trim().toUpperCase() ?? "";
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
    throw new StoreError("INVALID_CODE", "Coupon code 3-24 characters (A-Z, 0-9, -, _)", 422);
  }
  const value = round2(Number(input.value));
  if (!(value > 0)) throw new StoreError("INVALID_VALUE", "Coupon value must be greater than 0", 422);
  if (input.discountType === "percent" && value > 100) {
    throw new StoreError("INVALID_VALUE", "Percent discount cannot exceed 100", 422);
  }
  return withTenant(gymId, async (tx) => {
    const values = {
      code,
      description: input.description?.trim() || null,
      discountType: input.discountType === "amount" ? "amount" : "percent",
      value: money(value),
      minOrderAmount: money(Math.max(0, Number(input.minOrderAmount) || 0)),
      maxDiscount: input.maxDiscount != null && Number(input.maxDiscount) > 0 ? money(Number(input.maxDiscount)) : null,
      usageLimit: input.usageLimit != null && Number(input.usageLimit) > 0 ? Math.floor(Number(input.usageLimit)) : null,
      active: input.active !== false,
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      updatedAt: new Date(),
    };
    try {
      if (input.id) {
        const [row] = await tx
          .update(storeCoupons)
          .set(values)
          .where(and(eq(storeCoupons.id, input.id), eq(storeCoupons.gymId, gymId), isNull(storeCoupons.deletedAt)))
          .returning({ id: storeCoupons.id });
        if (!row) throw new StoreError("NOT_FOUND", "Coupon not found", 404);
        return { id: row.id };
      }
      const [row] = await tx.insert(storeCoupons).values({ gymId, ...values }).returning({ id: storeCoupons.id });
      return { id: row.id };
    } catch (e) {
      const err = e as { code?: string; cause?: { code?: string } };
      if (err?.code === "23505" || err?.cause?.code === "23505") {
        throw new StoreError("DUPLICATE_CODE", "This coupon code already exists", 409);
      }
      throw e;
    }
  });
}

export async function deleteCoupon(gymId: string, id: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .update(storeCoupons)
      .set({ deletedAt: new Date(), active: false, updatedAt: new Date() })
      .where(and(eq(storeCoupons.id, id), eq(storeCoupons.gymId, gymId), isNull(storeCoupons.deletedAt)))
      .returning({ id: storeCoupons.id });
    if (!row) throw new StoreError("NOT_FOUND", "Coupon not found", 404);
  });
}

/** Validate a coupon for an order amount and return the discount it grants. */
export async function validateCoupon(
  tx: Db,
  gymId: string,
  rawCode: string,
  amount: number
): Promise<{ id: string; code: string; discount: number }> {
  const code = rawCode?.trim().toUpperCase();
  if (!code) throw new StoreError("COUPON_REQUIRED", "Enter a coupon code", 422);
  const [c] = await tx
    .select()
    .from(storeCoupons)
    .where(and(eq(storeCoupons.gymId, gymId), sql`lower(${storeCoupons.code}) = ${code.toLowerCase()}`, isNull(storeCoupons.deletedAt)))
    .limit(1);
  if (!c || !c.active) throw new StoreError("COUPON_INVALID", "This coupon code is invalid", 422);
  const now = new Date();
  if (c.startsAt && c.startsAt > now) throw new StoreError("COUPON_INVALID", "This coupon is not active yet", 422);
  if (c.endsAt && c.endsAt < now) throw new StoreError("COUPON_EXPIRED", "This coupon has expired", 422);
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) {
    throw new StoreError("COUPON_LIMIT", "This coupon has reached its usage limit", 422);
  }
  if (amount < toNum(c.minOrderAmount)) {
    throw new StoreError("COUPON_MIN_ORDER", `Minimum order amount is ₹${toNum(c.minOrderAmount)}`, 422);
  }
  let discount = c.discountType === "percent" ? round2((amount * toNum(c.value)) / 100) : toNum(c.value);
  if (c.maxDiscount != null) discount = Math.min(discount, toNum(c.maxDiscount));
  discount = Math.min(round2(discount), round2(amount));
  if (!(discount > 0)) throw new StoreError("COUPON_INVALID", "This coupon grants no discount", 422);
  return { id: c.id, code: c.code, discount };
}
