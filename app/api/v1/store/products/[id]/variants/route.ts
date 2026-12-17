import { apiError } from "@/lib/auth/guard";
import { canDo, isUuid, okJson, readJsonBody, storeApiError, storeApiGuard, stripCost } from "@/lib/os/store/api";
import { getProduct, updateProduct, type VariantInput } from "@/lib/os/store/products";

/** POST /api/v1/store/products/[id]/variants — add a variant to were product. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<VariantInput>(req);
  if ("response" in parsed) return parsed.response;
  const v = parsed.body;
  if (!v.name?.trim() || !Number.isFinite(Number(v.price))) {
    return apiError(422, "VALIDATION_ERROR", "Variant name and price required");
  }
  try {
    const product = await getProduct(ctx.gymId, id);
    if (!product) return apiError(404, "NOT_FOUND", "Product not found");
    const canCost = canDo(ctx, "store.cost.view");
    const existing: VariantInput[] = product.variants.map((x) => ({
      id: x.id,
      name: x.name,
      attributesJson: x.attributesJson,
      sku: x.sku,
      barcode: x.barcode,
      mrp: x.mrp,
      price: x.price,
      costPrice: x.costPrice,
      reorderLevel: x.reorderLevel,
      isActive: x.isActive,
    }));
    const toSave: VariantInput = canCost ? v : { ...v, costPrice: undefined };
    await updateProduct(ctx.gymId, ctx.user.id, id, { variants: [...existing, { ...toSave, stock: 0 }] });
    const updated = await getProduct(ctx.gymId, id);
    const created = updated?.variants.find((x) => x.name === v.name.trim() && !existing.some((e) => e.id === x.id));
    const safeCreated = created && !canCost ? stripCost(created) : created;
    return okJson({ id: created?.id ?? null, variant: safeCreated ?? null }, 201);
  } catch (e) {
    return storeApiError(e, "Variant could not be saved");
  }
}
