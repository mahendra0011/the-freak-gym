import { okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listSaleReturns } from "@/lib/os/store/pos";

/** GET /api/v1/store/returns?from=&to=&saleId=&limit= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.reports", "store.pos", "store.sales.refund"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const from = sp.get("from") ?? undefined;
    const to = sp.get("to") ?? undefined;
    const saleId = sp.get("saleId");
    let rows = await listSaleReturns(ctx.gymId, { from, to, limit: Math.min(500, Math.max(1, Number(sp.get("limit") ?? 100) || 100)) });
    if (saleId) rows = rows.filter((r) => r.saleId === saleId);
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Returns failed to load");
  }
}
