import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { decideStockCount } from "@/lib/os/store/inventory";

/** POST /api/v1/store/inventory/counts/[id]/cancel */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.stock.count");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    await decideStockCount(ctx.gymId, { userId: ctx.user.id, isOwner: ctx.user.role === "owner", canApprove: true }, id, false);
    return okJson({ id, status: "cancelled" });
  } catch (e) {
    return storeApiError(e, "Stock count could not be cancelled");
  }
}
