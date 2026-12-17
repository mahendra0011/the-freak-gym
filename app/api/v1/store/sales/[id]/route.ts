import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getSale } from "@/lib/os/store/pos";

/** GET /api/v1/store/sales/[id] */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard(["store.pos", "store.reports"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const sale = await getSale(ctx.gymId, id);
    if (!sale) return apiError(404, "NOT_FOUND", "Sale not found");
    return okJson(sale);
  } catch (e) {
    return storeApiError(e, "Sale load nahi hui");
  }
}
