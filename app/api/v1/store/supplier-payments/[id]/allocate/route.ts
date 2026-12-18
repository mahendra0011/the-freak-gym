import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { allocateSupplierPayment } from "@/lib/os/store/purchases";

/** POST /api/v1/store/supplier-payments/[id]/allocate { allocations:[{purchaseId, amount}] } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard(["store.suppliers", "store.purchase"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ allocations?: { purchaseId: string; amount: number }[] }>(req);
  if ("response" in parsed) return parsed.response;
  const allocations = (Array.isArray(parsed.body.allocations) ? parsed.body.allocations : []).filter((a) => isUuid(a.purchaseId) && Number(a.amount) > 0);
  if (!allocations.length) return apiError(422, "VALIDATION_ERROR", "allocations[] required");
  try {
    await allocateSupplierPayment(ctx.gymId, ctx.user.id, id, allocations.map((a) => ({ purchaseId: a.purchaseId, amount: Number(a.amount) })));
    return okJson({ id, allocated: true });
  } catch (e) {
    return storeApiError(e, "Payment could not be allocated");
  }
}
