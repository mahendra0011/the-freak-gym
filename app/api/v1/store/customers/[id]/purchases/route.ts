import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listSales } from "@/lib/os/store/pos";

/** GET /api/v1/store/customers/[id]/purchases?limit= */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.customers");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const limit = Math.min(500, Math.max(1, Number(new URL(req.url).searchParams.get("limit") ?? 100) || 100));
    const items = await listSales(ctx.gymId, { customerId: id, limit });
    return okJson({ items, total: items.length });
  } catch (e) {
    return storeApiError(e, "Customer purchases failed to load");
  }
}
