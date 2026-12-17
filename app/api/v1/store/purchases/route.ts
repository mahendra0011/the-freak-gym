import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createPurchase, listPurchases, type PurchaseInput } from "@/lib/os/store/purchases";

/** GET /api/v1/store/purchases?from=&to=&supplierId=&status=&limit= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const rows = await listPurchases(ctx.gymId, {
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
      supplierId: sp.get("supplierId") ?? undefined,
      status: sp.get("status") ?? undefined,
      limit: Math.min(500, Math.max(1, Number(sp.get("limit") ?? 100) || 100)),
    });
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Purchases failed to load");
  }
}

/** POST /api/v1/store/purchases — goods received / supplier bill entry. */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<PurchaseInput>(req);
  if ("response" in parsed) return parsed.response;
  try {
    const res = await createPurchase(ctx.gymId, ctx.user.id, parsed.body);
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Purchase could not be saved");
  }
}
