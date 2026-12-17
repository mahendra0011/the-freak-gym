import { okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getLowStock } from "@/lib/os/store/reports";

/** GET /api/v1/store/inventory/low-stock — reorder suggestion with shortage qty. */
export async function GET() {
  const ctx = await storeApiGuard(["store.products", "store.reports", "store.pos"]);
  if ("response" in ctx) return ctx.response;
  try {
    const items = await getLowStock(ctx.gymId);
    return okJson({ items, total: items.length });
  } catch (e) {
    return storeApiError(e, "Low stock failed to load");
  }
}
