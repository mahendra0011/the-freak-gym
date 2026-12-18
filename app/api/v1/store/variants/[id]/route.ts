import { and, eq, isNull } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { productVariants } from "@/lib/db/schema";
import { canDo, isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit, money, qty3 } from "@/lib/os/store/core";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/v1/store/variants/[id] — price/meta edits (stock changes go through inventory). */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{
    name?: string;
    sku?: string | null;
    barcode?: string | null;
    mrp?: number;
    price?: number;
    costPrice?: number;
    reorderLevel?: number;
    isActive?: boolean;
    attributesJson?: Record<string, unknown>;
  }>(req);
  if ("response" in parsed) return parsed.response;
  const b = parsed.body;
  try {
    await withTenant(ctx.gymId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(productVariants)
        .where(and(eq(productVariants.id, id), eq(productVariants.gymId, ctx.gymId), isNull(productVariants.deletedAt)))
        .limit(1);
      if (!existing) throw Object.assign(new Error("Variant not found"), {});
      const patch: Partial<typeof productVariants.$inferInsert> = { updatedAt: new Date() };
      if (b.name !== undefined) {
        if (!b.name.trim()) throw Object.assign(new Error("Variant name required"), {});
        patch.name = b.name.trim();
      }
      if (b.sku !== undefined) patch.sku = b.sku?.trim() || null;
      if (b.barcode !== undefined) patch.barcode = b.barcode?.trim() || null;
      if (b.mrp !== undefined && Number.isFinite(Number(b.mrp))) patch.mrp = money(Number(b.mrp));
      if (b.price !== undefined && Number.isFinite(Number(b.price))) patch.price = money(Number(b.price));
      if (b.costPrice !== undefined && Number.isFinite(Number(b.costPrice)) && canDo(ctx, "store.cost.view")) {
        patch.costPrice = money(Number(b.costPrice));
      }
      if (b.reorderLevel !== undefined && Number.isFinite(Number(b.reorderLevel))) patch.reorderLevel = qty3(Number(b.reorderLevel));
      if (b.isActive !== undefined) patch.isActive = Boolean(b.isActive);
      if (b.attributesJson !== undefined) patch.attributesJson = b.attributesJson ?? {};
      await tx.update(productVariants).set(patch).where(and(eq(productVariants.id, id), eq(productVariants.gymId, ctx.gymId)));
      await audit(tx, ctx.gymId, ctx.user.id, "store.variant.update", "product_variants", id, existing, patch);
    });
    return okJson({ id });
  } catch (e) {
    if (e instanceof Error && !(e as { code?: string }).code && /required|not found/i.test(e.message)) {
      return apiError(e.message === "Variant not found" ? 404 : 422, "VALIDATION_ERROR", e.message);
    }
    return storeApiError(e, "Variant could not be updated");
  }
}

/** DELETE /api/v1/store/variants/[id] — soft delete. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    await withTenant(ctx.gymId, async (tx) => {
      const [existing] = await tx
        .select({ id: productVariants.id, stock: productVariants.stock })
        .from(productVariants)
        .where(and(eq(productVariants.id, id), eq(productVariants.gymId, ctx.gymId), isNull(productVariants.deletedAt)))
        .limit(1);
      if (!existing) throw Object.assign(new Error("Variant not found"), {});
      // Never hide stock: its batches would stay behind while the variant
      // leaves the catalog. Zero it with an inventory adjustment first.
      if (Number(existing.stock) > 0.0005) {
        throw Object.assign(new Error("Variant still has stock - adjust it to 0 first"), {});
      }
      await tx
        .update(productVariants)
        .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
        .where(eq(productVariants.id, id));
      await audit(tx, ctx.gymId, ctx.user.id, "store.variant.delete", "product_variants", id, existing, null);
    });
    return okJson({ id, deleted: true });
  } catch (e) {
    if (e instanceof Error && e.message === "Variant not found") return apiError(404, "NOT_FOUND", "Variant not found");
    if (e instanceof Error && e.message.includes("still has stock")) return apiError(409, "VARIANT_HAS_STOCK", e.message);
    return storeApiError(e, "Variant could not be deleted");
  }
}
