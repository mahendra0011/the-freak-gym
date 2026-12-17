import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { StoreError } from "@/lib/os/store/core";
import { deleteProduct, updateProduct } from "@/lib/os/store/products";

/** POST /api/v1/store/products/bulk { ids: string[], action: "activate" | "deactivate" | "delete" } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ ids?: unknown; action?: string }>(req);
  if ("response" in parsed) return parsed.response;
  const action = parsed.body.action;
  if (action !== "activate" && action !== "deactivate" && action !== "delete") {
    return apiError(422, "VALIDATION_ERROR", "action must be activate | deactivate | delete");
  }
  const ids = (Array.isArray(parsed.body.ids) ? parsed.body.ids : []).filter(isUuid).slice(0, 500);
  if (!ids.length) return apiError(422, "VALIDATION_ERROR", "ids[] required");
  try {
    const results: { id: string; ok: boolean; code?: string; message?: string }[] = [];
    for (const id of ids) {
      try {
        if (action === "delete") await deleteProduct(ctx.gymId, ctx.user.id, id);
        else await updateProduct(ctx.gymId, ctx.user.id, id, { status: action === "activate" ? "active" : "inactive" });
        results.push({ id, ok: true });
      } catch (e) {
        results.push({
          id,
          ok: false,
          code: e instanceof StoreError ? e.code : "ERROR",
          message: e instanceof StoreError ? e.message : "Failed",
        });
      }
    }
    return okJson({ results, updated: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length });
  } catch (e) {
    return storeApiError(e, "Bulk action fail done");
  }
}
