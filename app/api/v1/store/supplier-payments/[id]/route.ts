import { and, eq, isNull } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { purchases, supplierPaymentAllocations, supplierPayments } from "@/lib/db/schema";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit, money, round2, toNum } from "@/lib/os/store/core";

/**
 * DELETE /api/v1/store/supplier-payments/[id] — reverses allocations against
 * purchases (paid down, due up) and soft-deletes were payment.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard(["store.suppliers", "store.purchase"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const res = await withTenant(ctx.gymId, async (tx) => {
      const [pay] = await tx
        .select()
        .from(supplierPayments)
        .where(and(eq(supplierPayments.id, id), eq(supplierPayments.gymId, ctx.gymId), isNull(supplierPayments.deletedAt)))
        .limit(1)
        .for("update");
      if (!pay) return { error: 404 as const };
      const allocations = await tx
        .select()
        .from(supplierPaymentAllocations)
        .where(and(eq(supplierPaymentAllocations.paymentId, id), eq(supplierPaymentAllocations.gymId, ctx.gymId)));
      for (const a of allocations) {
        const amt = toNum(a.amount);
        const [p] = await tx
          .select()
          .from(purchases)
          .where(and(eq(purchases.id, a.purchaseId), eq(purchases.gymId, ctx.gymId)))
          .limit(1)
          .for("update");
        if (!p) continue;
        const newPaid = round2(Math.max(0, toNum(p.paid) - amt));
        const newDue = round2(toNum(p.due) + amt);
        await tx
          .update(purchases)
          .set({ paid: money(newPaid), due: money(newDue), updatedAt: new Date() })
          .where(and(eq(purchases.id, p.id), eq(purchases.gymId, ctx.gymId)));
      }
      await tx.delete(supplierPaymentAllocations).where(and(eq(supplierPaymentAllocations.paymentId, id), eq(supplierPaymentAllocations.gymId, ctx.gymId)));
      await tx
        .update(supplierPayments)
        .set({ deletedAt: new Date(), unallocatedAmount: "0" })
        .where(and(eq(supplierPayments.id, id), eq(supplierPayments.gymId, ctx.gymId)));
      await audit(tx, ctx.gymId, ctx.user.id, "store.supplier_payment.delete", "supplier_payments", id, pay, null);
      return { ok: true as const };
    });
    if ("error" in res) return apiError(404, "NOT_FOUND", "Payment not found");
    return okJson({ id, deleted: true });
  } catch (e) {
    return storeApiError(e, "Payment could not be deleted");
  }
}
