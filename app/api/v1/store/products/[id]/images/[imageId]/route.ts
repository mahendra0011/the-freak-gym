import { and, eq } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { productImages } from "@/lib/db/schema";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit } from "@/lib/os/store/core";

/** DELETE /api/v1/store/products/[id]/images/[imageId] */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; imageId: string }> }) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id, imageId } = await params;
  if (!isUuid(id) || !isUuid(imageId)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    await withTenant(ctx.gymId, async (tx) => {
      const removed = await tx
        .delete(productImages)
        .where(and(eq(productImages.id, imageId), eq(productImages.productId, id), eq(productImages.gymId, ctx.gymId)))
        .returning({ id: productImages.id, url: productImages.url });
      if (!removed.length) throw Object.assign(new Error("Image not found"), {});
      await audit(tx, ctx.gymId, ctx.user.id, "store.product.image.delete", "product_images", imageId, removed[0], null);
    });
    return okJson({ id: imageId, deleted: true });
  } catch (e) {
    if (e instanceof Error && e.message === "Image not found" && Object.keys(e).length === 0) {
      return apiError(404, "NOT_FOUND", "Image not found");
    }
    return storeApiError(e, "Image could not be deleted");
  }
}
