import { and, eq, isNull } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { purchaseOrders } from "@/lib/db/schema";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit } from "@/lib/os/store/core";
import { listPurchaseOrders } from "@/lib/os/store/purchases";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/v1/store/purchase-orders/[id] */
export async function GET(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const rows = await listPurchaseOrders(ctx.gymId, 1000);
    const po = rows.find((r) => r.id === id);
    if (!po) return apiError(404, "NOT_FOUND", "Purchase order not found");
    return okJson(po);
  } catch (e) {
    return storeApiError(e, "Purchase order failed to load");
  }
}

/** PATCH /api/v1/store/purchase-orders/[id] { expectedDate?, notes?, terms? } — draft only. */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ expectedDate?: string | null; notes?: string | null; terms?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  const b = parsed.body;
  try {
    const res = await withTenant(ctx.gymId, async (tx) => {
      const [po] = await tx
        .select()
        .from(purchaseOrders)
        .where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.gymId, ctx.gymId), isNull(purchaseOrders.deletedAt)))
        .limit(1);
      if (!po) return { error: 404 as const };
      if (po.status !== "draft") return { error: 409 as const };
      const patch: Partial<typeof purchaseOrders.$inferInsert> = { updatedAt: new Date() };
      if (b.expectedDate !== undefined) patch.expectedDate = b.expectedDate || null;
      if (b.notes !== undefined) patch.notes = b.notes?.trim() || null;
      if (b.terms !== undefined) patch.terms = b.terms?.trim() || null;
      await tx.update(purchaseOrders).set(patch).where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.gymId, ctx.gymId)));
      await audit(tx, ctx.gymId, ctx.user.id, "store.purchase_order.update", "purchase_orders", id, po, patch);
      return { ok: true as const };
    });
    if ("error" in res) {
      return res.error === 404 ? apiError(404, "NOT_FOUND", "Purchase order not found") : apiError(409, "NOT_DRAFT", "Only draft purchase orders can be edited");
    }
    return okJson({ id });
  } catch (e) {
    return storeApiError(e, "Purchase order could not be updated");
  }
}

/** DELETE /api/v1/store/purchase-orders/[id] — draft only (soft delete). */
export async function DELETE(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const res = await withTenant(ctx.gymId, async (tx) => {
      const [po] = await tx
        .select()
        .from(purchaseOrders)
        .where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.gymId, ctx.gymId), isNull(purchaseOrders.deletedAt)))
        .limit(1);
      if (!po) return { error: 404 as const };
      if (po.status !== "draft") return { error: 409 as const };
      await tx
        .update(purchaseOrders)
        .set({ deletedAt: new Date(), status: "cancelled", updatedAt: new Date() })
        .where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.gymId, ctx.gymId)));
      await audit(tx, ctx.gymId, ctx.user.id, "store.purchase_order.delete", "purchase_orders", id, po, null);
      return { ok: true as const };
    });
    if ("error" in res) {
      return res.error === 404 ? apiError(404, "NOT_FOUND", "Purchase order not found") : apiError(409, "NOT_DRAFT", "Only draft purchase orders can be deleted");
    }
    return okJson({ id, deleted: true });
  } catch (e) {
    return storeApiError(e, "Purchase order could not be deleted");
  }
}
