import { apiError } from "@/lib/auth/guard";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createStockCount, listStockCounts } from "@/lib/os/store/inventory";

/** GET /api/v1/store/inventory/counts */
export async function GET() {
  const ctx = await storeApiGuard("store.stock.count");
  if ("response" in ctx) return ctx.response;
  try {
    const rows = await listStockCounts(ctx.gymId, 100);
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Stock counts failed to load");
  }
}

/** POST /api/v1/store/inventory/counts { note?, items:[{productId, variantId?, countedQty}] } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.stock.count");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ note?: string | null; items?: { productId: string; variantId?: string | null; countedQty: number }[] }>(req);
  if ("response" in parsed) return parsed.response;
  const items = Array.isArray(parsed.body.items) ? parsed.body.items : [];
  if (!items.length) return apiError(422, "VALIDATION_ERROR", "items[] required");
  try {
    const res = await createStockCount(
      ctx.gymId,
      { userId: ctx.user.id, isOwner: ctx.user.role === "owner" },
      { note: parsed.body.note ?? null, items: items.map((i) => ({ productId: i.productId, variantId: i.variantId ?? null, countedQty: Number(i.countedQty) })) }
    );
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Stock count could not be saved");
  }
}
