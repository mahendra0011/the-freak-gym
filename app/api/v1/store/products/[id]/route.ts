import { badId, canDo, isUuid, okJson, readJsonBody, storeApiError, storeApiGuard, stripCost } from "@/lib/os/store/api";
import { deleteProduct, getProduct, updateProduct, type ProductInput } from "@/lib/os/store/products";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/v1/store/products/[id] */
export async function GET(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard(["store.products", "store.pos"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return badId();
  try {
    const p = await getProduct(ctx.gymId, id);
    if (!p) return okJson(null, 404);
    const canCost = canDo(ctx, "store.cost.view");
    if (canCost) return okJson(p);
    const { variants, ...rest } = p;
    return okJson({ ...stripCost(rest), variants: variants.map((v) => stripCost(v)) });
  } catch (e) {
    return storeApiError(e, "Product failed to load");
  }
}

/** PATCH /api/v1/store/products/[id] — stock is never accepted here. */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return badId();
  const parsed = await readJsonBody<Partial<ProductInput>>(req);
  if ("response" in parsed) return parsed.response;
  try {
    const body = { ...parsed.body };
    delete (body as Record<string, unknown>).stock;
    if (!canDo(ctx, "store.cost.view")) {
      delete (body as Record<string, unknown>).costPrice;
      delete (body as Record<string, unknown>).avgCost;
    }
    await updateProduct(ctx.gymId, ctx.user.id, id, body);
    return okJson({ id });
  } catch (e) {
    return storeApiError(e, "Product could not be updated");
  }
}

/** DELETE /api/v1/store/products/[id] — soft delete. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return badId();
  try {
    await deleteProduct(ctx.gymId, ctx.user.id, id);
    return okJson({ id, deleted: true });
  } catch (e) {
    return storeApiError(e, "Product could not be deleted");
  }
}
