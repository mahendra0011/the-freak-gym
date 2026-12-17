import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { storeCustomers, storeLoyaltyLedger } from "@/lib/db/schema";

/** Store customer row (loyalty wallet owner) linked to a member. */
export async function customerForMember(
  tx: Db,
  gymId: string,
  memberId: string
): Promise<{ id: string } | null> {
  const [row] = await tx
    .select({ id: storeCustomers.id })
    .from(storeCustomers)
    .where(and(eq(storeCustomers.gymId, gymId), eq(storeCustomers.memberId, memberId)))
    .limit(1);
  return row ?? null;
}

export async function loyaltyBalance(tx: Db, gymId: string, customerId: string): Promise<number> {
  const [row] = await tx
    .select({ bal: sql<number>`coalesce(sum(${storeLoyaltyLedger.points}), 0)::int` })
    .from(storeLoyaltyLedger)
    .where(and(eq(storeLoyaltyLedger.gymId, gymId), eq(storeLoyaltyLedger.customerId, customerId)));
  return Number(row?.bal ?? 0);
}

async function addLedger(
  tx: Db,
  gymId: string,
  input: { customerId: string; saleId?: string | null; type: string; points: number; note?: string | null; createdBy?: string | null }
) {
  await tx.insert(storeLoyaltyLedger).values({
    gymId,
    customerId: input.customerId,
    saleId: input.saleId ?? null,
    type: input.type,
    points: Math.round(input.points),
    note: input.note ?? null,
    createdBy: input.createdBy ?? null,
  });
}

/**
 * Redeem points (1 point = ₹1). Locks the customer row so two pending orders
 * cannot redeem the same balance. Returns how many points were actually used.
 */
export async function redeemLoyalty(
  tx: Db,
  gymId: string,
  customerId: string,
  wanted: number,
  note?: string | null,
  createdBy?: string | null
): Promise<number> {
  if (!(wanted > 0)) return 0;
  await tx
    .select({ id: storeCustomers.id })
    .from(storeCustomers)
    .where(and(eq(storeCustomers.id, customerId), eq(storeCustomers.gymId, gymId)))
    .limit(1)
    .for("update");
  const balance = await loyaltyBalance(tx, gymId, customerId);
  const take = Math.min(Math.floor(wanted), balance);
  if (take > 0) {
    await addLedger(tx, gymId, { customerId, type: "redeem", points: -take, note: note ?? "Redeemed on store order", createdBy });
  }
  return take;
}

/** Give points back when an order is cancelled / rejected / times out. */
export async function refundLoyalty(
  tx: Db,
  gymId: string,
  input: { memberId: string; points: number; note?: string | null }
): Promise<number> {
  if (!(input.points > 0)) return 0;
  const customer = await customerForMember(tx, gymId, input.memberId);
  if (!customer) return 0;
  await addLedger(tx, gymId, {
    customerId: customer.id,
    type: "refund",
    points: input.points,
    note: input.note ?? "Order cancelled - points returned",
  });
  return input.points;
}

/** Earn points on a confirmed sale (1 point per `pointsPerRupee` ₹). */
export async function awardLoyalty(
  tx: Db,
  gymId: string,
  input: { customerId: string; saleId: string; total: number; pointsPerRupee: number; createdBy?: string | null }
): Promise<number> {
  const points = Math.floor(input.total * input.pointsPerRupee);
  if (!(points > 0)) return 0;
  await addLedger(tx, gymId, {
    customerId: input.customerId,
    saleId: input.saleId,
    type: "earn",
    points,
    note: `Earned on sale`,
    createdBy: input.createdBy,
  });
  return points;
}
