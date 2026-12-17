import { apiError } from "@/lib/auth/guard";
import { canDo, okJson, readJsonBody, storeApiError, storeApiGuard, stripCost } from "@/lib/os/store/api";
import { createProduct, listProducts, type ProductInput } from "@/lib/os/store/products";

/** GET /api/v1/store/products?q=&categoryId=&brandId=&status=&stock=&limit= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.products", "store.pos"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const rows = await listProducts(ctx.gymId, {
      q: sp.get("q") ?? undefined,
      categoryId: sp.get("categoryId") ?? undefined,
      brandId: sp.get("brandId") ?? undefined,
      status: (sp.get("status") as "active" | "inactive" | "all" | null) ?? undefined,
      limit: Math.min(500, Math.max(1, Number(sp.get("limit") ?? 100) || 100)),
    });
    const withStock = sp.get("stock");
    const filtered = withStock && ["low", "out", "ok"].includes(withStock)
      ? rows.filter((r) => (withStock === "out" ? r.stock <= 0 : withStock === "low" ? r.stock > 0 && r.low : r.stock > 0 && !r.low))
      : rows;
    void withStock;
    const canCost = canDo(ctx, "store.cost.view");
    const pos = sp.get("pos") === "1";
    const data = filtered.map((r) => {
      const base = canCost ? r : stripCost(r);
      if (!pos) return base;
      return {
        id: r.id,
        name: r.name,
        sku: r.sku,
        barcode: r.barcode,
        price: r.sellingPrice || r.mrp,
        mrp: r.mrp,
        gstPercent: r.gstPercent,
        stock: r.stock,
        unit: r.unit,
        categoryName: r.categoryName,
        hasVariants: r.hasVariants,
        isActive: r.status === "active",
      };
    });
    return okJson({ items: data, total: data.length });
  } catch (e) {
    return storeApiError(e, "Products failed to load");
  }
}

/** POST /api/v1/store/products — create product (+ opening stock/variants). */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<ProductInput>(req);
  if ("response" in parsed) return parsed.response;
  try {
    if (!parsed.body.name || typeof parsed.body.name !== "string") {
      return apiError(422, "VALIDATION_ERROR", "Product name required");
    }
    if (!canDo(ctx, "store.cost.view")) {
      delete (parsed.body as Record<string, unknown>).costPrice;
      delete (parsed.body as Record<string, unknown>).avgCost;
    }
    const res = await createProduct(ctx.gymId, ctx.user.id, parsed.body);
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Product could not be saved");
  }
}
