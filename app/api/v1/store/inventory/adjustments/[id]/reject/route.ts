import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { decideStockAdjustment } from "@/lib/os/store/inventory";

/** POST /api/v1/store/inventory/adjustments/[id]/reject { note? } */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.stock.adjust");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    await decideStockAdjustment(ctx.gymId, { userId: ctx.user.id, isOwner: ctx.user.role === "owner", canApprove: true }, id, false);
    return okJson({ id, status: "rejected" });
  } catch (e) {
    return storeApiError(e, "Adjustment could not be rejected");
  }
}
