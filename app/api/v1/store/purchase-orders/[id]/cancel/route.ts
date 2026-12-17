import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { setPurchaseOrderStatus } from "@/lib/os/store/purchases";

/** POST /api/v1/store/purchase-orders/[id]/cancel */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    await setPurchaseOrderStatus(ctx.gymId, ctx.user.id, id, "cancelled");
    return okJson({ id, status: "cancelled" });
  } catch (e) {
    return storeApiError(e, "PO could not be cancelled");
  }
}
