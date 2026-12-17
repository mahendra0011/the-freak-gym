import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { deleteSupplier, listSuppliers, updateSupplier, type SupplierInput } from "@/lib/os/store/purchases";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/v1/store/suppliers/[id] */
export async function GET(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard(["store.suppliers", "store.purchase"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const row = (await listSuppliers(ctx.gymId)).find((s) => s.id === id);
    if (!row) return apiError(404, "NOT_FOUND", "Supplier not found");
    return okJson(row);
  } catch (e) {
    return storeApiError(e, "Supplier failed to load");
  }
}

/** PATCH /api/v1/store/suppliers/[id] */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.suppliers");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<Partial<SupplierInput>>(req);
  if ("response" in parsed) return parsed.response;
  try {
    await updateSupplier(ctx.gymId, ctx.user.id, id, parsed.body);
    return okJson({ id });
  } catch (e) {
    return storeApiError(e, "Supplier could not be updated");
  }
}

/** DELETE /api/v1/store/suppliers/[id] — soft delete (blocked with balance / live purchases). */
export async function DELETE(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.suppliers");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    await deleteSupplier(ctx.gymId, ctx.user.id, id);
    return okJson({ id, deleted: true });
  } catch (e) {
    return storeApiError(e, "Supplier could not be deleted");
  }
}
