import { canDo, isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listMovements } from "@/lib/os/store/inventory";

/** GET /api/v1/store/inventory/movements?productId=&type=&from=&to=&limit= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.products", "store.reports", "store.stock.adjust"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const productId = sp.get("productId");
    if (productId && !isUuid(productId)) return okJson({ items: [], total: 0 });
    const from = sp.get("from");
    const to = sp.get("to");
    let rows = await listMovements(ctx.gymId, {
      productId: productId || undefined,
      type: sp.get("type") || undefined,
      limit: Math.min(2000, Math.max(1, Number(sp.get("limit") ?? 300) || 300)),
    });
    if (from) rows = rows.filter((r) => r.createdAt.slice(0, 10) >= from);
    if (to) rows = rows.filter((r) => r.createdAt.slice(0, 10) <= to);
    if (!canDo(ctx, "store.cost.view")) rows = rows.map((r) => ({ ...r, unitCost: null }));
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Movements failed to load");
  }
}
