import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { deleteCategory, updateCategory } from "@/lib/os/store/catalog";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/v1/store/categories/[id] { name?, parentId?, sortOrder?, isActive? } */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ name?: string; parentId?: string | null; sortOrder?: number; isActive?: boolean }>(req);
  if ("response" in parsed) return parsed.response;
  const b = parsed.body;
  try {
    await updateCategory(ctx.gymId, ctx.user.id, id, {
      ...(b.name !== undefined ? { name: b.name } : {}),
      ...(b.parentId !== undefined ? { parentId: b.parentId || null } : {}),
      ...(b.sortOrder !== undefined ? { sortOrder: Number(b.sortOrder) || 0 } : {}),
      ...(b.isActive !== undefined ? { isActive: Boolean(b.isActive) } : {}),
    });
    return okJson({ id });
  } catch (e) {
    return storeApiError(e, "Category could not be updated");
  }
}

/** DELETE /api/v1/store/categories/[id] */
export async function DELETE(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    await deleteCategory(ctx.gymId, ctx.user.id, id);
    return okJson({ id, deleted: true });
  } catch (e) {
    return storeApiError(e, "Category could not be deleted");
  }
}
