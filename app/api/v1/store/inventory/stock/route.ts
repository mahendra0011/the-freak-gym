import { canDo, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listProducts, stockOverview } from "@/lib/os/store/products";

/** GET /api/v1/store/inventory/stock?categoryId=&stock=low|out|ok&q= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.products", "store.reports"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const canCost = canDo(ctx, "store.cost.view");
    const [rows, products] = await Promise.all([
      stockOverview(ctx.gymId, { includeCost: canCost }),
      listProducts(ctx.gymId, { status: "all", limit: 5000 }),
    ]);
    const catMap = new Map(products.map((p) => [p.id, p.categoryId]));
    const q = (sp.get("q") ?? "").trim().toLowerCase();
    const categoryId = sp.get("categoryId") || undefined;
    const stock = sp.get("stock");
    const items = rows
      .map((r) => ({ ...r, categoryId: catMap.get(r.productId) ?? null }))
      .filter((r) => !categoryId || r.categoryId === categoryId)
      .filter((r) => !q || r.name.toLowerCase().includes(q) || (r.sku ?? "").toLowerCase().includes(q))
      .filter((r) => (stock === "out" ? r.stock <= 0 : stock === "low" ? r.stock > 0 && r.low : stock === "ok" ? r.stock > 0 && !r.low : true));
    const totals = {
      quantity: items.reduce((s, r) => s + r.stock, 0),
      sellingValue: items.reduce((s, r) => s + r.stockValueSelling, 0),
      costValue: canCost ? items.reduce((s, r) => s + (r.stockValueCost ?? 0), 0) : null,
    };
    return okJson({ items, total: items.length, totals });
  } catch (e) {
    return storeApiError(e, "Stock failed to load");
  }
}
