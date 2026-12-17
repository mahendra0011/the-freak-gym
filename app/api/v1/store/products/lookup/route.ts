import { canDo, okJson, storeApiError, storeApiGuard, stripCost } from "@/lib/os/store/api";
import { findByBarcode } from "@/lib/os/store/products";

/** GET /api/v1/store/products/lookup?barcodes=a,b,c — bulk scan lookup (POS/offline refresh). */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.pos", "store.products"]);
  if ("response" in ctx) return ctx.response;
  try {
    const raw = new URL(req.url).searchParams.get("barcodes") ?? "";
    const codes = Array.from(new Set(raw.split(",").map((c) => c.trim()).filter(Boolean))).slice(0, 200);
    if (!codes.length) return okJson({ items: [] });
    const canCost = canDo(ctx, "store.cost.view");
    const items: Record<string, unknown>[] = [];
    for (const code of codes) {
      const res = await findByBarcode(ctx.gymId, code);
      if (!res) {
        items.push({ barcode: code, found: false });
        continue;
      }
      const { variants, ...rest } = res.product;
      const product = canCost ? res.product : { ...stripCost(rest), variants: variants.map((v) => stripCost(v)) };
      items.push({ barcode: code, found: true, variantId: res.variantId, product });
    }
    return okJson({ items, total: items.length });
  } catch (e) {
    return storeApiError(e, "Barcode lookup fail done");
  }
}
