import { canDo, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { resolveStoreActor } from "@/lib/os/store/actor";
import { checkout, listSales, type CheckoutInput } from "@/lib/os/store/pos";

/** GET /api/v1/store/sales?from=&to=&status=&q=&customerId=&staffId=&pending=1&limit= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.pos", "store.reports"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const rows = await listSales(ctx.gymId, {
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
      status: sp.get("status") ?? undefined,
      q: sp.get("q") ?? undefined,
      customerId: sp.get("customerId") ?? undefined,
      createdBy: sp.get("staffId") ?? undefined,
      pendingOnly: sp.get("pending") === "1",
      limit: Math.min(500, Math.max(1, Number(sp.get("limit") ?? 100) || 100)),
    });
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Sales failed to load");
  }
}

/** POST /api/v1/store/sales — checkout (idempotent on clientUuid). */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.pos");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<CheckoutInput>(req);
  if ("response" in parsed) return parsed.response;
  try {
    const actor = await resolveStoreActor(ctx.gymId, { id: ctx.user.id, role: ctx.user.role });
    const sale = await checkout(ctx.gymId, actor, parsed.body);
    return okJson(sale, 201);
  } catch (e) {
    return storeApiError(e, "Bill could not be completed");
  }
}

void canDo;
