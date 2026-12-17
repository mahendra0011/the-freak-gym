import { canDo, okJson, storeApiError, storeApiGuard, stripCost } from "@/lib/os/store/api";
import { findByBarcode } from "@/lib/os/store/products";

type Ctx = { params: Promise<{ code: string }> };

/** GET /api/v1/store/products/by-barcode/[code] — alias of /products/barcode/[code]. */
export async function GET(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard(["store.pos", "store.products"]);
  if ("response" in ctx) return ctx.response;
  const { code } = await params;
  try {
    const res = await findByBarcode(ctx.gymId, decodeURIComponent(code));
    if (!res) return okJson(null, 404);
    if (canDo(ctx, "store.cost.view")) return okJson(res);
    const { variants, ...rest } = res.product;
    return okJson({ variantId: res.variantId, product: { ...stripCost(rest), variants: variants.map((v) => stripCost(v)) } });
  } catch (e) {
    return storeApiError(e, "Barcode lookup fail done");
  }
}
