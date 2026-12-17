import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { withTenant } from "@/lib/db/client";
import { products, storeBrands, storeCategories } from "@/lib/db/schema";
import { audit, StoreError } from "./core";

export type CategoryRow = {
  id: string;
  name: string;
  parentId: string | null;
  parentName: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
};

export type BrandRow = {
  id: string;
  name: string;
  logoUrl: string | null;
  isActive: boolean;
  productCount: number;
};

/* ----------------------------- categories ----------------------------- */

export async function listCategories(gymId: string, tx?: Db): Promise<CategoryRow[]> {
  const run = async (db: Db) => {
    const rows = await db
      .select()
      .from(storeCategories)
      .where(and(eq(storeCategories.gymId, gymId), isNull(storeCategories.deletedAt)))
      .orderBy(asc(storeCategories.sortOrder), asc(storeCategories.name));
    const counts = await db
      .select({ categoryId: products.categoryId, c: sql<string>`count(*)` })
      .from(products)
      .where(and(eq(products.gymId, gymId), isNull(products.deletedAt)))
      .groupBy(products.categoryId);
    const byId = new Map(rows.map((r) => [r.id, r.name]));
    const countMap = new Map(counts.map((c) => [c.categoryId ?? "", Number(c.c)]));
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      parentId: r.parentId,
      parentName: r.parentId ? byId.get(r.parentId) ?? null : null,
      sortOrder: r.sortOrder,
      isActive: r.isActive,
      productCount: countMap.get(r.id) ?? 0,
    }));
  };
  return tx ? run(tx) : withTenant(gymId, run);
}

export async function createCategory(
  gymId: string,
  actorId: string,
  input: { name: string; parentId?: string | null; sortOrder?: number }
): Promise<{ id: string }> {
  const name = input.name.trim();
  if (!name || name.length > 80) throw new StoreError("INVALID_NAME", "Category name 1–80 characters ka hona chahiye", 422);
  return withTenant(gymId, async (tx) => {
    if (input.parentId) {
      const [p] = await tx
        .select({ id: storeCategories.id })
        .from(storeCategories)
        .where(and(eq(storeCategories.id, input.parentId), eq(storeCategories.gymId, gymId), isNull(storeCategories.deletedAt)))
        .limit(1);
      if (!p) throw new StoreError("PARENT_NOT_FOUND", "Parent category not found", 404);
    }
    const dup = await tx
      .select({ id: storeCategories.id })
      .from(storeCategories)
      .where(
        and(
          eq(storeCategories.gymId, gymId),
          isNull(storeCategories.deletedAt),
          sql`lower(${storeCategories.name}) = lower(${name})`,
          input.parentId ? eq(storeCategories.parentId, input.parentId) : isNull(storeCategories.parentId)
        )
      )
      .limit(1);
    if (dup.length) throw new StoreError("CATEGORY_EXISTS", "Is naam ki category pehle se hai", 409);
    const [row] = await tx
      .insert(storeCategories)
      .values({ gymId, name, parentId: input.parentId || null, sortOrder: input.sortOrder ?? 0 })
      .returning({ id: storeCategories.id });
    await audit(tx, gymId, actorId, "store.category.create", "store_categories", row.id, null, { name });
    return { id: row.id };
  });
}

export async function updateCategory(
  gymId: string,
  actorId: string,
  id: string,
  input: { name?: string; parentId?: string | null; sortOrder?: number; isActive?: boolean }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(storeCategories)
      .where(and(eq(storeCategories.id, id), eq(storeCategories.gymId, gymId), isNull(storeCategories.deletedAt)))
      .limit(1);
    if (!existing) throw new StoreError("NOT_FOUND", "Category not found", 404);
    if (input.parentId === id) throw new StoreError("INVALID_PARENT", "Category khud ka parent nahi ho sakti", 422);
    const patch: Partial<typeof storeCategories.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new StoreError("INVALID_NAME", "Category name required", 422);
      patch.name = name;
    }
    if (input.parentId !== undefined) patch.parentId = input.parentId || null;
    if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
    if (input.isActive !== undefined) patch.isActive = input.isActive;
    await tx.update(storeCategories).set(patch).where(eq(storeCategories.id, id));
    await audit(tx, gymId, actorId, "store.category.update", "store_categories", id, existing, patch);
  });
}

export async function deleteCategory(gymId: string, actorId: string, id: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const children = await tx
      .select({ id: storeCategories.id })
      .from(storeCategories)
      .where(and(eq(storeCategories.gymId, gymId), eq(storeCategories.parentId, id), isNull(storeCategories.deletedAt)))
      .limit(1);
    if (children.length) throw new StoreError("HAS_CHILDREN", "Pehle sub-categories delete karo", 409);
    const live = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.gymId, gymId), eq(products.categoryId, id), isNull(products.deletedAt)))
      .limit(1);
    if (live.length) throw new StoreError("IN_USE", "Is category mein products hain — pehle unhe hatao", 409);
    await tx
      .update(storeCategories)
      .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
      .where(and(eq(storeCategories.id, id), eq(storeCategories.gymId, gymId)));
    await audit(tx, gymId, actorId, "store.category.delete", "store_categories", id);
  });
}

/* ------------------------------- brands ------------------------------- */

export async function listBrands(gymId: string, tx?: Db): Promise<BrandRow[]> {
  const run = async (db: Db) => {
    const rows = await db
      .select()
      .from(storeBrands)
      .where(and(eq(storeBrands.gymId, gymId), isNull(storeBrands.deletedAt)))
      .orderBy(asc(storeBrands.name));
    const counts = await db
      .select({ brandId: products.brandId, c: sql<string>`count(*)` })
      .from(products)
      .where(and(eq(products.gymId, gymId), isNull(products.deletedAt)))
      .groupBy(products.brandId);
    const countMap = new Map(counts.map((c) => [c.brandId ?? "", Number(c.c)]));
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      logoUrl: r.logoUrl,
      isActive: r.isActive,
      productCount: countMap.get(r.id) ?? 0,
    }));
  };
  return tx ? run(tx) : withTenant(gymId, run);
}

export async function createBrand(
  gymId: string,
  actorId: string,
  input: { name: string; logoUrl?: string | null }
): Promise<{ id: string }> {
  const name = input.name.trim();
  if (!name || name.length > 80) throw new StoreError("INVALID_NAME", "Brand name 1–80 characters ka hona chahiye", 422);
  return withTenant(gymId, async (tx) => {
    const dup = await tx
      .select({ id: storeBrands.id })
      .from(storeBrands)
      .where(
        and(
          eq(storeBrands.gymId, gymId),
          isNull(storeBrands.deletedAt),
          sql`lower(${storeBrands.name}) = lower(${name})`
        )
      )
      .limit(1);
    if (dup.length) throw new StoreError("BRAND_EXISTS", "Is naam ka brand pehle se hai", 409);
    const [row] = await tx
      .insert(storeBrands)
      .values({ gymId, name, logoUrl: input.logoUrl || null })
      .returning({ id: storeBrands.id });
    await audit(tx, gymId, actorId, "store.brand.create", "store_brands", row.id, null, { name });
    return { id: row.id };
  });
}

export async function updateBrand(
  gymId: string,
  actorId: string,
  id: string,
  input: { name?: string; logoUrl?: string | null; isActive?: boolean }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(storeBrands)
      .where(and(eq(storeBrands.id, id), eq(storeBrands.gymId, gymId), isNull(storeBrands.deletedAt)))
      .limit(1);
    if (!existing) throw new StoreError("NOT_FOUND", "Brand not found", 404);
    const patch: Partial<typeof storeBrands.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new StoreError("INVALID_NAME", "Brand name required", 422);
      const dup = await tx
        .select({ id: storeBrands.id })
        .from(storeBrands)
        .where(
          and(
            eq(storeBrands.gymId, gymId),
            isNull(storeBrands.deletedAt),
            ne(storeBrands.id, id),
            sql`lower(${storeBrands.name}) = lower(${name})`
          )
        )
        .limit(1);
      if (dup.length) throw new StoreError("BRAND_EXISTS", "Is naam ka brand pehle se hai", 409);
      patch.name = name;
    }
    if (input.logoUrl !== undefined) patch.logoUrl = input.logoUrl || null;
    if (input.isActive !== undefined) patch.isActive = input.isActive;
    await tx.update(storeBrands).set(patch).where(eq(storeBrands.id, id));
    await audit(tx, gymId, actorId, "store.brand.update", "store_brands", id, existing, patch);
  });
}

export async function deleteBrand(gymId: string, actorId: string, id: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const live = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.gymId, gymId), eq(products.brandId, id), isNull(products.deletedAt)))
      .limit(1);
    if (live.length) throw new StoreError("IN_USE", "Is brand mein products hain — pehle unhe hatao", 409);
    await tx
      .update(storeBrands)
      .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
      .where(and(eq(storeBrands.id, id), eq(storeBrands.gymId, gymId)));
    await audit(tx, gymId, actorId, "store.brand.delete", "store_brands", id);
  });
}
