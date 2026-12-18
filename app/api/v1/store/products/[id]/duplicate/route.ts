import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { duplicateProduct } from "@/lib/os/store/products";

/** POST /api/v1/store/products/[id]/duplicate */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const res = await duplicateProduct(ctx.gymId, ctx.user.id, id);
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Product could not be duplicated");
  }
}
