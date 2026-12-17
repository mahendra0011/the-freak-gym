import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { deleteBrand, updateBrand } from "@/lib/os/store/catalog";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/v1/store/brands/[id] */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ name?: string; logoUrl?: string | null; isActive?: boolean }>(req);
  if ("response" in parsed) return parsed.response;
  const b = parsed.body;
  try {
    await updateBrand(ctx.gymId, ctx.user.id, id, {
      ...(b.name !== undefined ? { name: b.name } : {}),
      ...(b.logoUrl !== undefined ? { logoUrl: b.logoUrl || null } : {}),
      ...(b.isActive !== undefined ? { isActive: Boolean(b.isActive) } : {}),
    });
    return okJson({ id });
  } catch (e) {
    return storeApiError(e, "Brand could not be updated");
  }
}

/** DELETE /api/v1/store/brands/[id] */
export async function DELETE(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    await deleteBrand(ctx.gymId, ctx.user.id, id);
    return okJson({ id, deleted: true });
  } catch (e) {
    return storeApiError(e, "Brand could not be deleted");
  }
}
