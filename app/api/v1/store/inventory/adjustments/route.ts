import { apiError } from "@/lib/auth/guard";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createStockAdjustment, listAdjustments, type AdjustmentItemInput } from "@/lib/os/store/inventory";

const REASONS = ["damaged", "expired", "lost", "count_mismatch", "sample", "other"] as const;

/** GET /api/v1/store/inventory/adjustments?from=&to=&reason=&status= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.stock.adjust", "store.products"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const from = sp.get("from");
    const to = sp.get("to");
    const reason = sp.get("reason");
    const status = sp.get("status");
    let rows = await listAdjustments(ctx.gymId, 500);
    if (reason) rows = rows.filter((r) => r.reason === reason);
    if (status) rows = rows.filter((r) => r.status === status);
    if (from) rows = rows.filter((r) => r.createdAt.slice(0, 10) >= from);
    if (to) rows = rows.filter((r) => r.createdAt.slice(0, 10) <= to);
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Adjustments failed to load");
  }
}

/** POST /api/v1/store/inventory/adjustments { reason, note?, items:[{productId, variantId?, batchId?, qtyChange, note?}] } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.stock.adjust");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ reason?: string; note?: string | null; items?: AdjustmentItemInput[] }>(req);
  if ("response" in parsed) return parsed.response;
  const b = parsed.body;
  if (!b.reason || !REASONS.includes(b.reason as (typeof REASONS)[number])) {
    return apiError(422, "VALIDATION_ERROR", `reason must be one of: ${REASONS.join(", ")}`);
  }
  if (!Array.isArray(b.items) || !b.items.length) return apiError(422, "VALIDATION_ERROR", "items[] required");
  try {
    const res = await createStockAdjustment(
      ctx.gymId,
      { userId: ctx.user.id, isOwner: ctx.user.role === "owner" },
      {
        reason: b.reason as (typeof REASONS)[number],
        note: b.note ?? null,
        items: b.items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId ?? null,
          batchId: i.batchId ?? null,
          qtyChange: Number(i.qtyChange),
          note: i.note ?? null,
        })),
      }
    );
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Adjustment could not be saved");
  }
}
