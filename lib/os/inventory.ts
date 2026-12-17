import { and, asc, eq, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { equipment, lockers, members, products, users } from "@/lib/db/schema";
import { todayIST, daysBetween } from "./membership";

export type EquipmentRow = {
  id: string;
  name: string;
  brand: string | null;
  warrantyEnd: string | null;
  serviceDue: string | null;
  serviceInDays: number | null;
  status: string;
  cost: string | null;
};

export type LockerRow = {
  id: string;
  number: string;
  status: string;
  memberName: string | null;
  rent: string;
  dueDate: string | null;
};

export type ProductRow = {
  id: string;
  name: string;
  sku: string | null;
  mrp: string;
  cost: string;
  stock: number;
  lowStockAt: number;
  low: boolean;
};

export async function listEquipment(gymId: string): Promise<EquipmentRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(equipment)
      .where(eq(equipment.gymId, gymId))
      .orderBy(asc(equipment.name));
    const today = todayIST();
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      brand: r.brand,
      warrantyEnd: r.warrantyEnd,
      serviceDue: r.serviceDue,
      serviceInDays: r.serviceDue ? daysBetween(today, r.serviceDue) : null,
      status: r.status,
      cost: r.cost,
    }));
  });
}

export async function createEquipment(
  gymId: string,
  input: { name: string; brand?: string; warrantyEnd?: string; serviceDue?: string; cost?: number; status?: string }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(equipment)
      .values({
        gymId,
        name: input.name.trim(),
        brand: input.brand || null,
        warrantyEnd: input.warrantyEnd || null,
        serviceDue: input.serviceDue || null,
        cost: input.cost != null ? input.cost.toFixed(2) : null,
        status: input.status || "ok",
      })
      .returning({ id: equipment.id });
    return { id: row.id };
  });
}

export async function setEquipmentStatus(
  gymId: string,
  id: string,
  status: string
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(equipment)
      .set({ status })
      .where(and(eq(equipment.id, id), eq(equipment.gymId, gymId)))
      .returning({ id: equipment.id });
    if (!updated.length) throw new Error("Equipment not found");
  });
}

export async function listLockers(gymId: string): Promise<LockerRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: lockers.id,
        number: lockers.number,
        status: lockers.status,
        memberName: users.name,
        rent: lockers.rent,
        dueDate: lockers.dueDate,
      })
      .from(lockers)
      .leftJoin(members, eq(members.id, lockers.memberId))
      .leftJoin(users, eq(users.id, members.userId))
      .where(eq(lockers.gymId, gymId))
      .orderBy(asc(lockers.number));
    return rows;
  });
}

export async function createLocker(
  gymId: string,
  input: { number: string; rent: number }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(lockers)
      .values({ gymId, number: input.number.trim(), rent: input.rent.toFixed(2) })
      .returning({ id: lockers.id });
    return { id: row.id };
  });
}

export async function listProducts(gymId: string): Promise<ProductRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(products)
      .where(eq(products.gymId, gymId))
      .orderBy(asc(products.name));
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      sku: r.sku,
      mrp: r.mrp,
      cost: r.costPrice,
      stock: Number(r.stock),
      lowStockAt: Number(r.reorderLevel),
      low: Number(r.stock) <= Number(r.reorderLevel),
    }));
  });
}

export async function createProduct(
  gymId: string,
  input: { name: string; sku?: string; mrp: number; cost: number; stock: number; lowStockAt?: number }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(products)
      .values({
        gymId,
        name: input.name.trim(),
        sku: input.sku || null,
        mrp: input.mrp.toFixed(2),
        sellingPrice: input.mrp.toFixed(2),
        costPrice: input.cost.toFixed(2),
        avgCost: input.cost.toFixed(4),
        stock: String(input.stock),
        reorderLevel: String(input.lowStockAt ?? 5),
      })
      .returning({ id: products.id });
    return { id: row.id };
  });
}

export async function adjustStock(
  gymId: string,
  productId: string,
  delta: number
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    // Atomic conditional decrement/increment — never a stale absolute value.
    const updated = await tx
      .update(products)
      .set({ stock: sql`${products.stock} + ${delta}` })
      .where(
        and(
          eq(products.id, productId),
          eq(products.gymId, gymId),
          sql`${products.stock} + ${delta} >= 0`
        )
      )
      .returning({ id: products.id });
    if (!updated.length) throw new Error("Product not found or insufficient stock");
  });
}
