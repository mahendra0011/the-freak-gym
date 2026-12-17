import { canDo, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { expiringBatches } from "@/lib/os/store/inventory";

/** GET /api/v1/store/inventory/expiry-report?days=30|60|90&expired=1 */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.reports", "store.products"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const daysRaw = Number(sp.get("days") ?? 90);
    const days = [30, 60, 90].includes(daysRaw) ? daysRaw : Math.max(0, daysRaw || 90);
    const all = await expiringBatches(ctx.gymId, days);
    const onlyExpired = sp.get("expired") === "1";
    const rows = onlyExpired ? all.filter((r) => r.expired) : all;
    const canCost = canDo(ctx, "store.cost.view");
    const items = rows.map((r) => (canCost ? r : { ...r, costPrice: 0, value: 0 }));
    return okJson({
      items,
      total: items.length,
      buckets: {
        expired: all.filter((r) => r.expired).length,
        d30: all.filter((r) => !r.expired && r.daysLeft <= 30).length,
        d60: all.filter((r) => !r.expired && r.daysLeft > 30 && r.daysLeft <= 60).length,
        d90: all.filter((r) => !r.expired && r.daysLeft > 60 && r.daysLeft <= 90).length,
      },
    });
  } catch (e) {
    return storeApiError(e, "Expiry report failed to load");
  }
}
