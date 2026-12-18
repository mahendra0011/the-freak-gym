import { apiError } from "@/lib/auth/guard";
import { canDo, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getStoreSettings, updateStoreSettings, type StoreSettings } from "@/lib/os/store/core";
import { withTenant } from "@/lib/db/client";

/** GET /api/v1/store/settings */
export async function GET() {
  const ctx = await storeApiGuard("store.settings");
  if ("response" in ctx) return ctx.response;
  try {
    return okJson(await getStoreSettings(ctx.gymId));
  } catch (e) {
    return storeApiError(e, "Settings failed to load");
  }
}

/** PATCH /api/v1/store/settings — validated + audit-logged. Payment modes / role
 *  discount limits require the owner. */
export async function PATCH(req: Request) {
  const ctx = await storeApiGuard("store.settings");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<Partial<Record<keyof StoreSettings, unknown>>>(req);
  if ("response" in parsed) return parsed.response;
  try {
    if ((parsed.body.discountMaxByRole !== undefined || parsed.body.payModes !== undefined) && !canDo(ctx, "store.settings") ) {
      return apiError(403, "FORBIDDEN", "Owner only");
    }
    if ((parsed.body.discountMaxByRole !== undefined || parsed.body.payModes !== undefined) && ctx.user.role !== "owner") {
      return apiError(403, "OWNER_ONLY", "Only the owner can change payment modes / discount rules");
    }
    const res = await withTenant(ctx.gymId, (tx) => updateStoreSettings(tx, ctx.gymId, ctx.user.id, parsed.body));
    return okJson(res);
  } catch (e) {
    return storeApiError(e, "Settings could not be saved");
  }
}
