import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { round2 } from "@/lib/os/store/core";
import { getSale } from "@/lib/os/store/pos";

/** GET /api/v1/store/sales/[id]/returnable-items — per-line remaining qty + pro-rata refund value. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard(["store.pos", "store.sales.refund", "store.reports"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const sale = await getSale(ctx.gymId, id);
    if (!sale) return apiError(404, "NOT_FOUND", "Sale not found");
    if (sale.status === "cancelled") return okJson({ saleId: sale.id, invoiceNo: sale.invoiceNo, status: sale.status, items: [] });
    const items = sale.items.map((it) => {
      const remaining = Math.max(0, round2(it.qty - it.returnedQty));
      const unitRefund = it.qty > 0 ? round2(it.lineTotal / it.qty) : 0;
      return {
        saleItemId: it.id,
        productId: it.productId,
        variantId: it.variantId,
        productName: it.productName,
        sku: it.sku,
        qty: it.qty,
        returnedQty: it.returnedQty,
        returnableQty: remaining,
        unitPrice: it.price,
        gstPercent: it.gstPercent,
        unitRefund,
        refundValue: round2(unitRefund * remaining),
        batches: it.batches.map((b) => ({
          batchId: b.batchId,
          batchNo: b.batchNo,
          expiryDate: b.expiryDate,
          qty: b.qty,
          returnedQty: b.returnedQty,
          remaining: Math.max(0, round2(b.qty - b.returnedQty)),
        })),
      };
    });
    return okJson({ saleId: sale.id, invoiceNo: sale.invoiceNo, status: sale.status, paid: sale.paid, due: sale.due, items });
  } catch (e) {
    return storeApiError(e, "Returnable items failed to load");
  }
}
