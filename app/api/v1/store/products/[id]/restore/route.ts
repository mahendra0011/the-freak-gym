import { badId, isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { restoreProduct } from "@/lib/os/store/products";

/** POST /api/v1/store/products/[id]/restore — bring a soft-deleted product back from Trash (inactive). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return badId();
  try {
    await restoreProduct(ctx.gymId, ctx.user.id, id);
    return okJson({ id, restored: true });
  } catch (e) {
    return storeApiError(e, "Product could not be restored");
  }
}
