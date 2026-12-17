import { apiError } from "@/lib/auth/guard";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listHeldBills, saveHeldBill } from "@/lib/os/store/pos";

/** GET /api/v1/store/held-bills */
export async function GET() {
  const ctx = await storeApiGuard("store.pos");
  if ("response" in ctx) return ctx.response;
  try {
    const items = await listHeldBills(ctx.gymId, ctx.user.id);
    return okJson({ items, total: items.length });
  } catch (e) {
    return storeApiError(e, "Held bills failed to load");
  }
}

/** POST /api/v1/store/held-bills { label?, customerId?, cartJson, note? } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.pos");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ label?: string | null; customerId?: string | null; cartJson?: unknown; note?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  if (parsed.body.cartJson === undefined) return apiError(422, "VALIDATION_ERROR", "cartJson required");
  try {
    const res = await saveHeldBill(ctx.gymId, ctx.user.id, {
      label: parsed.body.label ?? null,
      customerId: parsed.body.customerId ?? null,
      cartJson: parsed.body.cartJson,
      note: parsed.body.note ?? null,
    });
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Held bill could not be saved");
  }
}
