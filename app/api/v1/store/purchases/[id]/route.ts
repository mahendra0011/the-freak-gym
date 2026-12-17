import { and, eq, isNull } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { purchases } from "@/lib/db/schema";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit } from "@/lib/os/store/core";
import { getPurchase } from "@/lib/os/store/purchases";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/v1/store/purchases/[id] */
export async function GET(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const p = await getPurchase(ctx.gymId, id);
    if (!p) return apiError(404, "NOT_FOUND", "Purchase not found");
    return okJson(p);
  } catch (e) {
    return storeApiError(e, "Purchase failed to load");
  }
}

/** PATCH /api/v1/store/purchases/[id] — limited: supplierInvoiceNo, supplierInvoiceDate, notes, attachmentUrl. */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ supplierInvoiceNo?: string | null; supplierInvoiceDate?: string | null; notes?: string | null; attachmentUrl?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  const b = parsed.body;
  try {
    const res = await withTenant(ctx.gymId, async (tx) => {
      const [p] = await tx
        .select()
        .from(purchases)
        .where(and(eq(purchases.id, id), eq(purchases.gymId, ctx.gymId), isNull(purchases.deletedAt)))
        .limit(1);
      if (!p) return { error: 404 as const };
      if (p.status === "cancelled") return { error: 409 as const };
      const patch: Partial<typeof purchases.$inferInsert> = { updatedAt: new Date() };
      if (b.supplierInvoiceNo !== undefined) patch.supplierInvoiceNo = b.supplierInvoiceNo?.trim() || null;
      if (b.supplierInvoiceDate !== undefined) patch.supplierInvoiceDate = b.supplierInvoiceDate || null;
      if (b.notes !== undefined) patch.notes = b.notes?.trim() || null;
      if (b.attachmentUrl !== undefined) patch.attachmentUrl = b.attachmentUrl || null;
      await tx.update(purchases).set(patch).where(and(eq(purchases.id, id), eq(purchases.gymId, ctx.gymId)));
      await audit(tx, ctx.gymId, ctx.user.id, "store.purchase.update", "purchases", id, p, patch);
      return { ok: true as const };
    });
    if ("error" in res) {
      return res.error === 404 ? apiError(404, "NOT_FOUND", "Purchase not found") : apiError(409, "PURCHASE_CANCELLED", "Cancelled purchase edit cannot be done");
    }
    return okJson({ id });
  } catch (e) {
    return storeApiError(e, "Purchase could not be updated");
  }
}
