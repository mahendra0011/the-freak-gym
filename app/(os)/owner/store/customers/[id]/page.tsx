import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { round2 } from "@/lib/os/store/core";
import { getSale, listCreditNotes, listCustomers, listSaleReturns, listSales } from "@/lib/os/store/pos";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";
import CreditNoteCancel from "@/components/os/store/CreditNoteCancel";

export const metadata: Metadata = { title: "Customer Ledger" };

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("store.customers");
  const { id } = await params;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Customer" desc="Ledger, bills and credit notes." />
        <Panel><Empty title="Customer is not available" hint="Gym account + database configuration is required." /></Panel>
      </div>
    );
  }
  const gymId = user.gymId;
  const customers = await listCustomers(gymId, { limit: 5000 });
  const customer = customers.find((c) => c.id === id);
  if (!customer) notFound();

  const [sales, returnsAll, notes] = await Promise.all([
    listSales(gymId, { customerId: id, limit: 500 }),
    listSaleReturns(gymId, { limit: 1000 }),
    listCreditNotes(gymId, { customerId: id }),
  ]);
  const saleIds = new Set(sales.map((s) => s.id));

  type Entry = { date: string; type: "sale" | "payment" | "return" | "credit_note"; ref: string; note: string; amount: number };
  const entries: Entry[] = [];
  let paymentsTotal = 0;
  const favMap = new Map<string, { name: string; qty: number; amount: number }>();
  for (const s of sales) {
    if (s.status === "cancelled") continue;
    entries.push({ date: s.createdAt.slice(0, 10), type: "sale", ref: s.invoiceNo, note: `${s.itemCount} item(s)`, amount: round2(s.total) });
    const detail = await getSale(gymId, s.id);
    for (const it of detail?.items ?? []) {
      const cur = favMap.get(it.productId) ?? { name: it.productName, qty: 0, amount: 0 };
      cur.qty += it.qty;
      cur.amount += it.lineTotal;
      favMap.set(it.productId, cur);
    }
    for (const pay of detail?.payments ?? []) {
      if (pay.reversedAt || pay.mode === "store_credit") continue;
      paymentsTotal += pay.amount;
      entries.push({ date: pay.paidAt.slice(0, 10), type: "payment", ref: s.invoiceNo, note: `Payment (${pay.mode})`, amount: -round2(pay.amount) });
    }
  }
  const favourites = [...favMap.entries()].map(([productId, v]) => ({ productId, ...v })).sort((a, b) => b.qty - a.qty).slice(0, 5);
  const returns = returnsAll.filter((r) => saleIds.has(r.saleId) && r.status !== "cancelled");
  for (const r of returns) {
    if (r.restoreDue > 0.005) {
      entries.push({ date: r.createdAt.slice(0, 10), type: "return", ref: r.returnNo, note: `Return (${r.invoiceNo})`, amount: -round2(r.restoreDue) });
    }
  }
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
  const closingDue = Math.max(0, round2(running));
  const creditBalance = round2(notes.filter((n) => !n.cancelledAt).reduce((s, n) => s + n.balance, 0));

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title={customer.name}
        desc={`${customer.customerType === "member" ? "Member" : "Walk-in"} customer · Ledger, bills, credit notes and outstanding.`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/customers" className="os-btn os-btn-secondary os-btn-sm">← All customers</Link>
            <Link href={`/owner/store/pos?customerId=${customer.id}`} className="os-btn os-btn-primary os-btn-sm">New bill</Link>
          </div>
        }
      />

      <StatGrid
        items={[
          { label: "Outstanding", value: formatINR(customer.outstanding), hint: "Current due" },
          { label: "Credit limit", value: customer.creditLimit > 0 ? formatINR(customer.creditLimit) : "—", hint: customer.creditLimit > 0 ? `${customer.creditDays} days` : "No credit" },
          { label: "Total purchases", value: formatINR(customer.totalPurchases), hint: `${customer.billCount} bills` },
          { label: "Credit note balance", value: formatINR(creditBalance), hint: "Usable store credit" },
        ]}
      />

      <Panel
        title="Customer details"
        action={
          <div className="flex flex-wrap gap-1.5">
            <Tag tone={customer.customerType === "member" ? "ok" : "neutral"}>{customer.customerType === "member" ? "Member" : "Walk-in"}</Tag>
            {customer.creditLimit > 0 && customer.outstanding > customer.creditLimit && <Tag tone="bad">Over limit</Tag>}
            {customer.memberId && <Tag tone="neutral">Gym member linked</Tag>}
          </div>
        }
      >
        <div className="grid gap-2 px-4 py-3 text-[12px] text-os-secondary sm:grid-cols-2 lg:grid-cols-4">
          <p>Phone: <span className="text-os-text">{customer.phone ?? "—"}</span></p>
          <p>Email: <span className="text-os-text">{customer.email ?? "—"}</span></p>
          <p>Credit: <span className="text-os-text">{customer.creditLimit > 0 ? `${formatINR(customer.creditLimit)} · ${customer.creditDays} days` : "Not allowed"}</span></p>
          <p>Total paid: <span className="text-os-text">{formatINR(paymentsTotal)}</span></p>
          {customer.lastPurchaseAt && <p>Last purchase: <span className="text-os-text">{customer.lastPurchaseAt.slice(0, 10)}</span></p>}
          {customer.notes && <p className="sm:col-span-2 lg:col-span-4">Notes: <span className="text-os-text">{customer.notes}</span></p>}
        </div>
      </Panel>

      <Panel title="Running ledger" action={<span className="text-[11px] text-os-muted">Closing due {formatINR(closingDue)}</span>}>
        {ledger.length === 0 ? (
          <Empty title="No ledger entries yet" hint="Entries will appear when there are bills, payments or returns." />
        ) : (
          <Table head={["Date", "Type", "Ref", "Note", "Amount", "Balance"]}>
            {ledger.map((e, idx) => (
              <tr key={`${e.ref}-${idx}`} className="border-b border-os-line/60">
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{e.date}</td>
                <td className="px-4 py-2.5">
                  <Tag tone={e.type === "sale" ? "warn" : e.type === "payment" ? "ok" : "neutral"}>{e.type.replace("_", " ")}</Tag>
                </td>
                <td className="px-4 py-2.5 font-medium text-os-text">{e.ref}</td>
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted">{e.note}</td>
                <td className={`px-4 py-2.5 text-right tabular-nums ${e.amount < 0 ? "text-os-success" : "text-os-secondary"}`}>
                  {e.amount < 0 ? `− ${formatINR(Math.abs(e.amount))}` : formatINR(e.amount)}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-os-text">{formatINR(e.balance)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title="Bills" action={<Link href="/owner/store/sales" className="text-[11px] font-semibold text-os-accent hover:underline">All sales →</Link>}>
        {sales.length === 0 ? (
          <Empty title="No bill yet" hint="Create this customer's first bill on POS." />
        ) : (
          <Table head={["Invoice", "Date", "Status", "Items", "Total", "Paid", "Due", ""]}>
            {sales.map((s) => (
              <tr key={s.id} className="border-b border-os-line/60">
                <td className="px-4 py-2.5 font-medium text-os-text">{s.invoiceNo}</td>
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{s.createdAt.slice(0, 10)}</td>
                <td className="px-4 py-2.5"><Tag tone={s.status === "paid" ? "ok" : s.status === "cancelled" ? "bad" : "warn"}>{s.status}</Tag></td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{s.itemCount}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{formatINR(s.total)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{formatINR(s.paid)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-warning">{s.due > 0.005 ? formatINR(s.due) : "—"}</td>
                <td className="px-4 py-2.5 text-right">
                  <Link href={`/owner/store/sales/${s.id}`} className="os-btn os-btn-ghost os-btn-sm">Open</Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title="Favourite products" action={<span className="text-[11px] text-os-muted">Most purchased</span>}>
        {favourites.length === 0 ? (
          <Empty title="No purchases yet" hint="Once there are bills, the most purchased products will appear here." />
        ) : (
          <Table head={["Product", "Qty bought", "Amount"]}>
            {favourites.map((p) => (
              <tr key={p.productId} className="border-b border-os-line/60">
                <td className="px-4 py-2.5 font-medium text-os-text">{p.name}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{p.qty}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{formatINR(p.amount)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title="Credit notes" action={<Link href="/owner/store/credit-notes" className="text-[11px] font-semibold text-os-accent hover:underline">All credit notes →</Link>}>
        {notes.length === 0 ? (
          <Empty title="any credit note not" hint="Refunds ya goodwill credit yahan dikhenge." />
        ) : (
          <Table head={["Credit note", "Date", "Amount", "Used", "Balance", "Expiry", ""]}>
            {notes.map((n) => (
              <tr key={n.id} className={`border-b border-os-line/60 ${n.cancelledAt ? "opacity-50" : ""}`}>
                <td className="px-4 py-2.5 font-medium text-os-text">{n.creditNoteNo}{n.cancelledAt ? " · cancelled" : ""}</td>
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{n.createdAt.slice(0, 10)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{formatINR(n.amount)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{formatINR(n.usedAmount)}</td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-os-text">{formatINR(n.balance)}</td>
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{n.expiresAt ?? "—"}</td>
                <td className="px-4 py-2.5 text-right">
                  <CreditNoteCancel id={n.id} creditNoteNo={n.creditNoteNo} usedAmount={n.usedAmount} cancelled={!!n.cancelledAt} />
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
