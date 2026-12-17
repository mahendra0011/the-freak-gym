import { and, eq, sql } from "drizzle-orm";
import { okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { toNum } from "@/lib/os/store/core";
import { listProducts } from "@/lib/os/store/products";
import { stockBatches } from "@/lib/db/schema";

/**
 * GET /api/v1/store/inventory/reconciliation
 * Products where `products.stock` differs from the sum of live batch quantities.
 */
export async function GET() {
  const ctx = await storeApiGuard(["store.reports", "store.products"]);
  if ("response" in ctx) return ctx.response;
  try {
    const { withTenant } = await import("@/lib/db/client");
    const data = await withTenant(ctx.gymId, async (tx) => {
      const rows = await listProducts(ctx.gymId, { status: "all", limit: 5000 }, tx);
      const batchSums = await tx
        .select({
          productId: stockBatches.productId,
          variantId: stockBatches.variantId,
          qty: sql<string>`coalesce(sum(${stockBatches.qtyAvailable}), 0)`,
        })
        .from(stockBatches)
        .where(and(eq(stockBatches.gymId, ctx.gymId), sql`${stockBatches.qtyAvailable} <> 0`))
        .groupBy(stockBatches.productId, stockBatches.variantId);
      const byProduct = new Map<string, number>();
      for (const b of batchSums) byProduct.set(b.productId, (byProduct.get(b.productId) ?? 0) + toNum(b.qty));
      const items = rows
        .map((p) => {
          const batchQty = Math.round((byProduct.get(p.id) ?? 0) * 1000) / 1000;
          const drift = Math.round((p.stock - batchQty) * 1000) / 1000;
          return { productId: p.id, name: p.name, sku: p.sku, productStock: p.stock, batchQty, drift };
        })
        .filter((r) => Math.abs(r.drift) > 0.0005);
      return { items, total: items.length, driftTotalQty: items.reduce((s, r) => s + Math.abs(r.drift), 0) };
    });
    return okJson(data);
  } catch (e) {
    return storeApiError(e, "Reconciliation failed to load");
  }
}
