import { apiError } from "@/lib/auth/guard";
import { canDo, isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listMovements } from "@/lib/os/store/inventory";

/** GET /api/v1/store/products/[id]/stock-history?type=&limit= */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard(["store.products", "store.stock.adjust", "store.pos"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const sp = new URL(req.url).searchParams;
    const rows = await listMovements(ctx.gymId, {
      productId: id,
      type: sp.get("type") || undefined,
      limit: Math.min(1000, Math.max(1, Number(sp.get("limit") ?? 200) || 200)),
    });
    const safeRows = canDo(ctx, "store.cost.view") ? rows : rows.map((r) => ({ ...r, unitCost: null }));
    return okJson({ items: safeRows, total: safeRows.length });
  } catch (e) {
    return storeApiError(e, "Stock history failed to load");
  }
}
