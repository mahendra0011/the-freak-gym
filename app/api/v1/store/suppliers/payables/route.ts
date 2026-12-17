import { okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listSupplierDues, listSuppliers } from "@/lib/os/store/purchases";

/** GET /api/v1/store/suppliers/payables?supplierId= — supplier-wise outstanding + bill-wise dues. */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.suppliers", "store.purchase", "store.reports"]);
  if ("response" in ctx) return ctx.response;
  try {
    const supplierId = new URL(req.url).searchParams.get("supplierId") || undefined;
    const [suppliers, dues] = await Promise.all([listSuppliers(ctx.gymId), listSupplierDues(ctx.gymId, supplierId)]);
    const aging = suppliers
      .filter((s) => s.due > 0.005 || s.advance > 0.005)
      .filter((s) => !supplierId || s.id === supplierId)
      .map((s) => {
        const supDues = dues.filter((d) => d.supplierId === s.id);
        const today = Date.now();
        const buckets = { current: 0, d1_30: 0, d31_60: 0, d60plus: 0 };
        for (const d of supDues) {
          const days = Math.floor((today - new Date(d.purchaseDate).getTime()) / 86400000);
          if (days <= (s.paymentTermsDays || 0)) buckets.current += d.due;
          else if (days <= 30) buckets.d1_30 += d.due;
          else if (days <= 60) buckets.d31_60 += d.due;
          else buckets.d60plus += d.due;
        }
        return { supplierId: s.id, name: s.name, phone: s.phone, paymentTermsDays: s.paymentTermsDays, due: s.due, advance: s.advance, outstanding: s.outstanding, buckets };
      });
    return okJson({
      suppliers: aging,
      dues,
      totals: {
        due: dues.reduce((sum, d) => sum + d.due, 0),
        advance: suppliers.reduce((sum, s) => sum + s.advance, 0),
      },
    });
  } catch (e) {
    return storeApiError(e, "Payables failed to load");
  }
}
