import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { round2 } from "@/lib/os/store/core";
import { listPurchaseReturns, listPurchases, listSupplierPayments, listSuppliers } from "@/lib/os/store/purchases";

/**
 * GET /api/v1/store/suppliers/[id]/ledger?from=&to=
 * Running ledger: opening balance + purchases (payable up) - payments - returns => closing payable/advance.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard(["store.suppliers", "store.purchase"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const sp = new URL(req.url).searchParams;
  const from = sp.get("from");
  const to = sp.get("to");
  try {
    const [suppliers, purchases, payments, returns] = await Promise.all([
      listSuppliers(ctx.gymId),
      listPurchases(ctx.gymId, { supplierId: id, limit: 1000 }),
      listSupplierPayments(ctx.gymId, { supplierId: id, limit: 1000 }),
      listPurchaseReturns(ctx.gymId, 500),
    ]);
    const supplier = suppliers.find((s) => s.id === id);
    if (!supplier) return apiError(404, "NOT_FOUND", "Supplier not found");

    type Entry = { date: string; type: "purchase" | "payment" | "return"; ref: string; note: string; amount: number };
    const entries: Entry[] = [];
    for (const p of purchases) {
      if (p.status === "cancelled") continue;
      entries.push({ date: p.purchaseDate, type: "purchase", ref: p.purchaseNo, note: p.supplierInvoiceNo ? `Bill ${p.supplierInvoiceNo}` : "Purchase", amount: round2(p.total) });
    }
    for (const pay of payments) {
      entries.push({ date: pay.paidOn, type: "payment", ref: pay.paymentNo, note: pay.reference ? `${pay.mode} - ${pay.reference}` : `Payment (${pay.mode})`, amount: -round2(pay.amount) });
    }
    for (const r of returns) {
      if (r.supplierName !== supplier.name) continue;
      if (r.status === "cancelled") continue;
      entries.push({ date: r.returnDate, type: "return", ref: r.returnNo, note: r.reason || `Return of ${r.purchaseNo}`, amount: -round2(r.total) });
    }
    entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    let running = round2(supplier.openingBalance);
    const ledger: (Entry & { balance: number })[] = [];
    if (supplier.openingBalance !== 0 && (!from || from <= (entries[0]?.date ?? from))) {
      ledger.push({ date: entries[0]?.date ?? from ?? "", type: "purchase", ref: "Opening", note: "Opening balance", amount: running, balance: running });
    }
    for (const e of entries) {
      running = round2(running + e.amount);
      if (from && e.date < from) continue;
      if (to && e.date > to) continue;
      ledger.push({ ...e, balance: running });
    }
    const closing = round2(running);
    return okJson({
      supplier: { id: supplier.id, name: supplier.name, company: supplier.company, phone: supplier.phone, gstin: supplier.gstin },
      openingBalance: supplier.openingBalance,
      entries: ledger,
      closingBalance: closing,
      payable: closing > 0 ? closing : 0,
      advance: closing < 0 ? round2(-closing) : 0,
    });
  } catch (e) {
    return storeApiError(e, "Supplier ledger failed to load");
  }
}
