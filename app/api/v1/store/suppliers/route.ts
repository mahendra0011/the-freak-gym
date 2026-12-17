import { apiError } from "@/lib/auth/guard";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createSupplier, listSuppliers, type SupplierInput } from "@/lib/os/store/purchases";

/** GET /api/v1/store/suppliers?q=&hasDue=1 */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.suppliers", "store.purchase"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    let rows = await listSuppliers(ctx.gymId, { q: sp.get("q") ?? undefined });
    if (sp.get("hasDue") === "1") rows = rows.filter((s) => s.outstanding > 0.005);
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Suppliers failed to load");
  }
}

/** POST /api/v1/store/suppliers */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.suppliers");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<SupplierInput>(req);
  if ("response" in parsed) return parsed.response;
  if (!parsed.body.name?.trim()) return apiError(422, "VALIDATION_ERROR", "Supplier name required");
  try {
    const res = await createSupplier(ctx.gymId, ctx.user.id, parsed.body);
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Supplier could not be saved");
  }
}
