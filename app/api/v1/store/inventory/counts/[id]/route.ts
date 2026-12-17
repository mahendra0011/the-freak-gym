import { and, eq, inArray } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { stockCountItems, stockCounts } from "@/lib/db/schema";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { qty3 } from "@/lib/os/store/core";
import { listStockCounts } from "@/lib/os/store/inventory";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/v1/store/inventory/counts/[id] */
export async function GET(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.stock.count");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const rows = await listStockCounts(ctx.gymId, 200);
    const found = rows.find((r) => r.id === id);
    if (!found) return apiError(404, "NOT_FOUND", "Stock count not found");
    return okJson(found);
  } catch (e) {
    return storeApiError(e, "Stock count failed to load");
  }
}

/** PATCH /api/v1/store/inventory/counts/[id] { items:[{id, countedQty}] } — update counted quantities while open. */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.stock.count");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ items?: { id: string; countedQty: number }[] }>(req);
  if ("response" in parsed) return parsed.response;
  const items = (Array.isArray(parsed.body.items) ? parsed.body.items : []).filter((i) => isUuid(i.id) && Number.isFinite(Number(i.countedQty)));
  if (!items.length) return apiError(422, "VALIDATION_ERROR", "items:[{id, countedQty}] required");
  try {
    const updated = await withTenant(ctx.gymId, async (tx) => {
      const [count] = await tx
        .select()
        .from(stockCounts)
        .where(and(eq(stockCounts.id, id), eq(stockCounts.gymId, ctx.gymId)))
        .limit(1);
      if (!count) return { error: 404 as const };
      if (count.status !== "review" && count.status !== "counting") return { error: 409 as const };
      for (const it of items) {
        await tx
          .update(stockCountItems)
          .set({ countedQty: qty3(Number(it.countedQty)) })
          .where(and(eq(stockCountItems.id, it.id), eq(stockCountItems.countId, id), eq(stockCountItems.gymId, ctx.gymId)));
      }
      const rows = await tx.select().from(stockCountItems).where(and(eq(stockCountItems.countId, id), eq(stockCountItems.gymId, ctx.gymId)));
      return { rows: rows.length };
    });
    if ("error" in updated) {
      return updated.error === 404 ? apiError(404, "NOT_FOUND", "Stock count not found") : apiError(409, "ALREADY_DECIDED", "Ye count already decide has already been done");
    }
    void inArray;
    const rows = await listStockCounts(ctx.gymId, 200);
    return okJson(rows.find((r) => r.id === id) ?? { id });
  } catch (e) {
    return storeApiError(e, "Count could not be updated");
  }
}
