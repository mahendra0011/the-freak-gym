import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createPurchase, listPurchaseOrders, type PurchaseInput } from "@/lib/os/store/purchases";

/**
 * POST /api/v1/store/purchase-orders/[id]/receive
 * Body: PurchaseInput without `supplierId`/`purchaseOrderId` (taken from were PO).
 * Creates were purchase (goods received), updates stock/batches and PO received qty/status.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<Partial<PurchaseInput>>(req);
  if ("response" in parsed) return parsed.response;
  try {
    const rows = await listPurchaseOrders(ctx.gymId, 1000);
    const po = rows.find((r) => r.id === id);
    if (!po) return apiError(404, "NOT_FOUND", "Purchase order not found");
    if (po.status === "cancelled" || po.status === "received") {
      return apiError(409, "PO_NOT_RECEIVABLE", "Ye PO receive cannot be done");
    }
    const items = Array.isArray(parsed.body.items) ? parsed.body.items : [];
    if (!items.length) return apiError(422, "VALIDATION_ERROR", "items[] required");
    const res = await createPurchase(ctx.gymId, ctx.user.id, {
      ...parsed.body,
      supplierId: po.supplierId,
      purchaseOrderId: id,
      items,
    });
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Purchase order could not be received");
  }
}
