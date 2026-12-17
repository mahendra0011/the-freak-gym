import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createSupplierPayment, listSupplierPayments } from "@/lib/os/store/purchases";

/** GET /api/v1/store/supplier-payments?supplierId=&from=&to=&limit= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.suppliers", "store.purchase"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const from = sp.get("from");
    const to = sp.get("to");
    let rows = await listSupplierPayments(ctx.gymId, {
      supplierId: sp.get("supplierId") || undefined,
      limit: Math.min(500, Math.max(1, Number(sp.get("limit") ?? 100) || 100)),
    });
    if (from) rows = rows.filter((r) => r.paidOn >= from);
    if (to) rows = rows.filter((r) => r.paidOn <= to);
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Supplier payments failed to load");
  }
}

/** POST /api/v1/store/supplier-payments { supplierId, amount, mode, paidOn?, reference?, note?, allocations?:[{purchaseId, amount}] } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard(["store.suppliers", "store.purchase"]);
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<Parameters<typeof createSupplierPayment>[2]>(req);
  if ("response" in parsed) return parsed.response;
  try {
    const res = await createSupplierPayment(ctx.gymId, ctx.user.id, parsed.body);
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Supplier payment could not be saved");
  }
}
