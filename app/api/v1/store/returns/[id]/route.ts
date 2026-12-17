import { apiError } from "@/lib/auth/guard";
import { canDo, isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getSale, hideSaleCost, listSaleReturns } from "@/lib/os/store/pos";

/** GET /api/v1/store/returns/[id] — return header with were parent sale detail. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard(["store.reports", "store.pos", "store.sales.refund"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const rows = await listSaleReturns(ctx.gymId, { limit: 1000 });
    const ret = rows.find((r) => r.id === id);
    if (!ret) return apiError(404, "NOT_FOUND", "Return not found");
    const sale = await getSale(ctx.gymId, ret.saleId);
    return okJson({ ...ret, sale: sale && !canDo(ctx, "store.cost.view") ? hideSaleCost(sale) : sale });
  } catch (e) {
    return storeApiError(e, "Return failed to load");
  }
}
