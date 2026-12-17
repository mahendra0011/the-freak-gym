import { okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getStoreSettings } from "@/lib/os/store/core";
import { listCustomers, listHeldBills } from "@/lib/os/store/pos";
import { listProducts } from "@/lib/os/store/products";

/** GET /api/v1/store/sync/pull?since= — delta for POS offline cache (no cost). */
export async function GET(req: Request) {
  const ctx = await storeApiGuard("store.pos");
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const since = sp.get("since");
    const [allProducts, customers, held, settings] = await Promise.all([
      listProducts(ctx.gymId, { status: "all", limit: 2000 }),
      listCustomers(ctx.gymId, { limit: 2000 }),
      listHeldBills(ctx.gymId, ctx.user.id),
      getStoreSettings(ctx.gymId),
    ]);
    const products = allProducts
      .filter((p) => !since || p.updatedAt >= since)
      .map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        barcode: p.barcode,
        price: p.sellingPrice || p.mrp,
        mrp: p.mrp,
        gstPercent: p.gstPercent,
        taxInclusive: p.taxInclusive,
        stock: p.stock,
        unit: p.unit,
        categoryId: p.categoryId,
        brandId: p.brandId,
        isActive: p.status === "active",
        hasVariants: p.hasVariants,
        updatedAt: p.updatedAt,
      }));
    return okJson({
      serverTime: new Date().toISOString(),
      products,
      customers,
      heldBills: held,
      settings: {
        name: settings.name,
        taxEnabled: settings.taxEnabled,
        taxDefaultPercent: settings.taxDefaultPercent,
        taxInclusiveDefault: settings.taxInclusiveDefault,
        roundOff: settings.roundOff,
        allowNegativeStock: settings.allowNegativeStock,
        payModes: settings.payModes,
        upiId: settings.upiId,
        invoiceTemplate: settings.invoiceTemplate,
      },
    });
  } catch (e) {
    return storeApiError(e, "Sync pull fail done");
  }
}
