import { apiError } from "@/lib/auth/guard";
import { canDo, isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getSale, hideSaleCost } from "@/lib/os/store/pos";

/** GET /api/v1/store/sales/[id] */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard(["store.pos", "store.reports"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const sale = await getSale(ctx.gymId, id);
    if (!sale) return apiError(404, "NOT_FOUND", "Sale not found");
    return okJson(canDo(ctx, "store.cost.view") ? sale : hideSaleCost(sale));
  } catch (e) {
    return storeApiError(e, "Sale failed to load");
  }
}
