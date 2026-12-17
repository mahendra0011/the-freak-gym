import { canDo, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getStoreDashboard } from "@/lib/os/store/reports";

/** GET /api/v1/store/dashboard?range=7|30 */
export async function GET(req: Request) {
  const ctx = await storeApiGuard("store.dashboard");
  if ("response" in ctx) return ctx.response;
  try {
    const range = new URL(req.url).searchParams.get("range") === "30" ? 30 : 7;
    const data = await getStoreDashboard(ctx.gymId, range, canDo(ctx, "store.profit.view"));
    return okJson(data);
  } catch (e) {
    return storeApiError(e, "Dashboard failed to load");
  }
}
