import { canDo, isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listBatches } from "@/lib/os/store/inventory";

/** GET /api/v1/store/inventory/batches?productId=&onlyAvailable=1&days=30|60|90 */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.products", "store.reports", "store.pos"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const productId = sp.get("productId");
    if (productId && !isUuid(productId)) return okJson({ items: [], total: 0 });
    const daysRaw = sp.get("days");
    const days = daysRaw !== null && Number.isFinite(Number(daysRaw)) ? Math.max(0, Number(daysRaw)) : undefined;
    const rows = await listBatches(ctx.gymId, {
      productId: productId || undefined,
      onlyAvailable: sp.get("onlyAvailable") === "1",
      expiringInDays: days,
      limit: Math.min(1000, Math.max(1, Number(sp.get("limit") ?? 500) || 500)),
    });
    const canCost = canDo(ctx, "store.cost.view");
    const items = canCost ? rows : rows.map((r) => ({ ...r, costPrice: 0 }));
    return okJson({ items, total: items.length });
  } catch (e) {
    return storeApiError(e, "Batches failed to load");
  }
}
