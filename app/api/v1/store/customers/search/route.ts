import { okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { searchPosCustomers } from "@/lib/os/store/pos";

/** GET /api/v1/store/customers/search?q= — POS picker: members + walk-ins with due & credit limit. */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.pos", "store.customers"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const limit = Math.min(50, Math.max(1, Number(sp.get("limit") ?? 15) || 15));
    const items = await searchPosCustomers(ctx.gymId, sp.get("q") ?? "", limit);
    return okJson({ items, total: items.length });
  } catch (e) {
    return storeApiError(e, "Customer search fail done");
  }
}
