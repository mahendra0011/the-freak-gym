import { canDo, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listProducts } from "@/lib/os/store/products";
import { csvResponse, toCsv } from "@/lib/os/csv";
import { todayIST } from "@/lib/os/membership";

/**
 * GET /api/v1/store/products/export?format=csv|xlsx&q=&categoryId=&brandId=&status=
 * Cost columns are omitted without `store.cost.view`.
 */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.export", "store.products"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const format = sp.get("format") === "xlsx" ? "xlsx" : "csv";
    const canCost = canDo(ctx, "store.cost.view");
    const rows = await listProducts(ctx.gymId, {
      q: sp.get("q") ?? undefined,
      categoryId: sp.get("categoryId") ?? undefined,
      brandId: sp.get("brandId") ?? undefined,
      status: (sp.get("status") as "active" | "inactive" | "all" | null) ?? "all",
      limit: 5000,
    });
    const headers = [
      "name",
      "sku",
      "barcode",
      "category",
      "brand",
      "unit",
      "mrp",
      "selling_price",
      ...(canCost ? ["cost_price", "avg_cost"] : []),
      "gst_percent",
      "hsn_code",
      "stock",
      "reorder_level",
      "status",
    ];
    const data = rows.map((r) => [
      r.name,
      r.sku ?? "",
      r.barcode ?? "",
      r.categoryName ?? "",
      r.brandName ?? "",
      r.unit,
      r.mrp,
      r.sellingPrice,
      ...(canCost ? [r.costPrice, r.avgCost] : []),
      r.gstPercent,
      r.hsnCode ?? "",
      r.stock,
      r.reorderLevel,
      r.status,
    ]);
    const stamp = todayIST();
    if (format === "xlsx") {
      const { xlsxResponse } = await import("@/lib/os/xlsx");
      const objects = data.map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? ""])));
      return xlsxResponse(objects, `store-products-${stamp}.xlsx`, "Products");
    }
    return csvResponse(toCsv([headers, ...data]), `store-products-${stamp}.csv`);
  } catch (e) {
    return storeApiError(e, "Products export fail done");
  }
}
