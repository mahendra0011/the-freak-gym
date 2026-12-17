import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { round2 } from "@/lib/os/store/core";
import { getSale, listCreditNotes, listCustomers, listSaleReturns, listSales } from "@/lib/os/store/pos";

/**
 * GET /api/v1/store/customers/[id]/ledger
 * Sales (+ due), payments (-), return due-restore (-), credit notes => closing due.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard(["store.customers", "store.dues.collect"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const customers = await listCustomers(ctx.gymId, { limit: 5000 });
    const customer = customers.find((c) => c.id === id);
    if (!customer) return apiError(404, "NOT_FOUND", "Customer not found");
    const sales = await listSales(ctx.gymId, { customerId: id, limit: 500 });
    const saleIds = new Set(sales.map((s) => s.id));

    type Entry = { date: string; type: "sale" | "payment" | "return" | "credit_note"; ref: string; note: string; amount: number };
    const entries: Entry[] = [];
    let paymentsTotal = 0;
    for (const s of sales) {
      if (s.status === "cancelled") continue;
      entries.push({ date: s.createdAt.slice(0, 10), type: "sale", ref: s.invoiceNo, note: `${s.itemCount} item(s)`, amount: round2(s.total) });
      const detail = await getSale(ctx.gymId, s.id);
      for (const pay of detail?.payments ?? []) {
        if (pay.reversedAt) continue;
        if (pay.mode === "store_credit") continue; // redeem handled via credit note balance
        paymentsTotal += pay.amount;
        entries.push({ date: pay.paidAt.slice(0, 10), type: "payment", ref: s.invoiceNo, note: `Payment (${pay.mode})`, amount: -round2(pay.amount) });
      }
    }
    const returns = (await listSaleReturns(ctx.gymId, { limit: 1000 })).filter((r) => saleIds.has(r.saleId) && r.status !== "cancelled");
    for (const r of returns) {
      if (r.restoreDue > 0.005) {
        entries.push({ date: r.createdAt.slice(0, 10), type: "return", ref: r.returnNo, note: `Return (${r.invoiceNo})`, amount: -round2(r.restoreDue) });
      }
    }
    const notes = await listCreditNotes(ctx.gymId, { customerId: id });
    for (const n of notes) {
      if (n.cancelledAt) continue;
      entries.push({ date: n.createdAt.slice(0, 10), type: "credit_note", ref: n.creditNoteNo, note: n.note || "Credit note issued", amount: -round2(n.amount) });
    }
    entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    let running = 0;
    const ledger = entries.map((e) => {
      running = round2(running + e.amount);
      return { ...e, balance: running };
    });
    return okJson({
      customer: { id: customer.id, name: customer.name, phone: customer.phone, creditLimit: customer.creditLimit, creditDays: customer.creditDays },
      entries: ledger,
      closingDue: Math.max(0, round2(running)),
      outstanding: customer.outstanding,
      totalSales: customer.totalPurchases,
      totalPaid: round2(paymentsTotal),
      creditNotesBalance: round2(notes.filter((n) => !n.cancelledAt).reduce((s, n) => s + n.balance, 0)),
    });
  } catch (e) {
    return storeApiError(e, "Customer ledger failed to load");
  }
}
