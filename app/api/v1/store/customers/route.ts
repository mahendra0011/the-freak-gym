import { apiError } from "@/lib/auth/guard";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createCustomer, listCustomers } from "@/lib/os/store/pos";

/** GET /api/v1/store/customers?q=&type=&hasDue=1&limit= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.customers", "store.pos"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const type = sp.get("type");
    const rows = await listCustomers(ctx.gymId, {
      q: sp.get("q") ?? undefined,
      type: type === "member" || type === "walk_in" ? type : undefined,
      hasDue: sp.get("hasDue") === "1",
      limit: Math.min(500, Math.max(1, Number(sp.get("limit") ?? 100) || 100)),
    });
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Customers failed to load");
  }
}

/** POST /api/v1/store/customers { name, phone?, email?, creditLimit?, creditDays?, notes? } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard(["store.customers", "store.pos"]);
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ name?: string; phone?: string | null; email?: string | null; creditLimit?: number; creditDays?: number; notes?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  const name = parsed.body.name?.trim();
  if (!name) return apiError(422, "VALIDATION_ERROR", "Customer name required");
  try {
    const res = await createCustomer(ctx.gymId, ctx.user.id, { ...parsed.body, name });
    return okJson(res, res.existing ? 200 : 201);
  } catch (e) {
    return storeApiError(e, "Customer could not be saved");
  }
}
