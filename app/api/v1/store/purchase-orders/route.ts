import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createPurchaseOrder, listPurchaseOrders } from "@/lib/os/store/purchases";

/** GET /api/v1/store/purchase-orders?status=&supplierId=&from=&to= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    let rows = await listPurchaseOrders(ctx.gymId, 300);
    const status = sp.get("status");
    const supplierId = sp.get("supplierId");
    const from = sp.get("from");
    const to = sp.get("to");
    if (status) rows = rows.filter((r) => r.status === status);
    if (supplierId) rows = rows.filter((r) => r.supplierId === supplierId);
    if (from) rows = rows.filter((r) => r.createdAt.slice(0, 10) >= from);
    if (to) rows = rows.filter((r) => r.createdAt.slice(0, 10) <= to);
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Purchase orders failed to load");
  }
}

/** POST /api/v1/store/purchase-orders { supplierId, expectedDate?, notes?, terms?, items:[{productId, variantId?, qty, rate, gstPercent?}] } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<Parameters<typeof createPurchaseOrder>[2]>(req);
  if ("response" in parsed) return parsed.response;
  try {
    const res = await createPurchaseOrder(ctx.gymId, ctx.user.id, parsed.body);
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Purchase order could not be saved");
  }
}
