import { okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listPurchaseReturns, listSuppliers } from "@/lib/os/store/purchases";

/** GET /api/v1/store/purchase-returns?from=&to=&supplierId= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const from = sp.get("from");
    const to = sp.get("to");
    const supplierId = sp.get("supplierId");
    let rows = await listPurchaseReturns(ctx.gymId, 300);
    if (from) rows = rows.filter((r) => r.returnDate >= from);
    if (to) rows = rows.filter((r) => r.returnDate <= to);
    if (supplierId) {
      const sup = (await listSuppliers(ctx.gymId)).find((s) => s.id === supplierId);
      rows = sup ? rows.filter((r) => r.supplierName === sup.name) : [];
    }
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Purchase returns failed to load");
  }
}
