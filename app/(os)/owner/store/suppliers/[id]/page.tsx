import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { round2 } from "@/lib/os/store/core";
import { listPurchaseReturns, listPurchases, listSupplierPayments, listSuppliers } from "@/lib/os/store/purchases";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";
import SupplierAllocateClient, { type OpenPurchase } from "@/components/os/store/SupplierAllocateClient";

export const metadata: Metadata = { title: "Supplier Ledger" };

export default async function SupplierDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("store.suppliers");
  const { id } = await params;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Supplier" desc="Ledger, payments aur purchase history." />
        <Panel><Empty title="Supplier available nahi hai" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const gymId = user.gymId;
  const [suppliers, purchases, payments, returns] = await Promise.all([
    listSuppliers(gymId),
    listPurchases(gymId, { supplierId: id, limit: 1000 }),
    listSupplierPayments(gymId, { supplierId: id, limit: 1000 }),
    listPurchaseReturns(gymId, 500),
  ]);
  const supplier = suppliers.find((s) => s.id === id);
  if (!supplier) notFound();

  type Entry = { date: string; type: "purchase" | "payment" | "return"; ref: string; note: string; amount: number };
  const entries: Entry[] = [];
  for (const p of purchases) {
    if (p.status === "cancelled") continue;
    entries.push({ date: p.purchaseDate, type: "purchase", ref: p.purchaseNo, note: p.supplierInvoiceNo ? `Bill ${p.supplierInvoiceNo}` : "Purchase", amount: round2(p.total) });
  }
  for (const pay of payments) {
    entries.push({ date: pay.paidOn, type: "payment", ref: pay.paymentNo, note: pay.reference ? `${pay.mode} - ${pay.reference}` : `Payment (${pay.mode})`, amount: -round2(pay.amount) });
  }
  const supplierReturns = returns.filter((r) => r.supplierName === supplier.name && r.status !== "cancelled");
  for (const ret of supplierReturns) {
    entries.push({ date: ret.returnDate, type: "return", ref: ret.returnNo, note: ret.reason || `Return of ${ret.purchaseNo}`, amount: -round2(ret.total) });
  }
  entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  let running = round2(supplier.openingBalance);
  const ledger: (Entry & { balance: number })[] = [];
  for (const e of entries) {
    running = round2(running + e.amount);
    ledger.push({ ...e, balance: running });
  }
  const closing = round2(running);
  const payable = closing > 0 ? closing : 0;
  const advance = closing < 0 ? round2(-closing) : 0;

  const openPurchases: OpenPurchase[] = purchases
    .filter((p) => p.status !== "cancelled" && p.due > 0.005)
    .map((p) => ({ id: p.id, purchaseNo: p.purchaseNo, purchaseDate: p.purchaseDate, due: p.due }));
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title={supplier.name}
        desc={`${supplier.company ?? "Supplier"} · Ledger, outstanding bills, payments aur allocation.`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/suppliers" className="os-btn os-btn-secondary os-btn-sm">← All suppliers</Link>
            <Link href="/owner/store/purchases" className="os-btn os-btn-secondary os-btn-sm">Purchases</Link>
            <Link href="/owner/store/purchases/new" className="os-btn os-btn-primary os-btn-sm">New purchase</Link>
          </div>
        }
      />

      <StatGrid
        items={[
          { label: "Closing payable", value: formatINR(payable), hint: "Bills minus payments/returns" },
          { label: "Advance", value: formatINR(advance), hint: "Unallocated/extra payment" },
          { label: "Purchases", value: formatINR(supplier.purchasesTotal), hint: `${supplier.purchasesCount} bills` },
          { label: "Payments", value: formatINR(totalPaid), hint: `${payments.length} payments` },
        ]}
      />

      <Panel
        title="Supplier details"
        action={
          <div className="flex flex-wrap gap-1.5">
            {supplier.isActive ? <Tag tone="ok">Active</Tag> : <Tag tone="neutral">Inactive</Tag>}
            {payable > 0 ? <Tag tone="warn">Payable</Tag> : advance > 0 ? <Tag tone="neutral">Advance</Tag> : null}
          </div>
        }
      >
        <div className="grid gap-2 px-4 py-3 text-[12px] text-os-secondary sm:grid-cols-2 lg:grid-cols-4">
          <p>Phone: <span className="text-os-text">{supplier.phone ?? "—"}</span></p>
          <p>GSTIN: <span className="text-os-text">{supplier.gstin ?? "—"}</span></p>
          <p>Terms: <span className="text-os-text">{supplier.paymentTermsDays > 0 ? `${supplier.paymentTermsDays} days` : "Immediate"}</span></p>
          <p>Opening balance: <span className="text-os-text">{formatINR(supplier.openingBalance)}</span></p>
          {supplier.address && <p className="sm:col-span-2 lg:col-span-4">Address: <span className="text-os-text whitespace-pre-line">{supplier.address}</span></p>}
        </div>
      </Panel>

      <Panel title="Running ledger" action={<span className="text-[11px] text-os-muted">Opening {formatINR(supplier.openingBalance)} → Closing {formatINR(closing)}</span>}>
        {ledger.length === 0 ? (
          <Empty title="Koi ledger entry nahi" hint="Purchases, payments ya returns hone par yahan entries aayengi." />
        ) : (
          <Table head={["Date", "Type", "Ref", "Note", "Amount", "Balance"]}>
            {supplier.openingBalance !== 0 && (
              <tr className="border-b border-os-line/60">
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted">{ledger[0]?.date ?? "—"}</td>
                <td className="px-4 py-2.5"><Tag>Opening</Tag></td>
                <td className="px-4 py-2.5 text-os-secondary">Opening balance</td>
                <td className="px-4 py-2.5 text-os-muted">Carried forward</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{formatINR(supplier.openingBalance)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{formatINR(supplier.openingBalance)}</td>
              </tr>
            )}
            {ledger.map((e, idx) => (
              <tr key={`${e.ref}-${idx}`} className="border-b border-os-line/60">
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{e.date}</td>
                <td className="px-4 py-2.5">
                  <Tag tone={e.type === "purchase" ? "warn" : e.type === "payment" ? "ok" : "neutral"}>{e.type}</Tag>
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

      <Panel title="Outstanding purchase bills" action={<span className="text-[11px] text-os-muted">{openPurchases.length} open</span>}>
        {openPurchases.length === 0 ? (
          <Empty title="Sab bills clear hain" hint="Koi outstanding purchase bill nahi hai." />
        ) : (
          <Table head={["Purchase no", "Date", "Due", ""]}>
            {openPurchases.map((p) => (
              <tr key={p.id} className="border-b border-os-line/60">
                <td className="px-4 py-2.5 font-medium text-os-text">{p.purchaseNo}</td>
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{p.purchaseDate}</td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-os-warning">{formatINR(p.due)}</td>
                <td className="px-4 py-2.5 text-right">
                  <Link href={`/owner/store/purchases/${p.id}`} className="os-btn os-btn-ghost os-btn-sm">Open</Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title="Supplier payments" action={<span className="text-[11px] text-os-muted">Unallocated amount kisi bhi open bill par allocate karo</span>}>
        <SupplierAllocateClient payments={payments} purchases={openPurchases} />
      </Panel>

      <Panel title="Purchase returns">
        {supplierReturns.length === 0 ? (
          <Empty title="Koi purchase return nahi" hint="Supplier ko maal wapas karne par yahan dikhega." />
        ) : (
          <Table head={["Return no", "Date", "Purchase", "Reason", "Total"]}>
            {supplierReturns.map((ret) => (
              <tr key={ret.id} className="border-b border-os-line/60">
                <td className="px-4 py-2.5 font-medium text-os-text">{ret.returnNo}</td>
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{ret.returnDate}</td>
                <td className="px-4 py-2.5 text-os-secondary">{ret.purchaseNo}</td>
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted">{ret.reason ?? "—"}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{formatINR(ret.total)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
