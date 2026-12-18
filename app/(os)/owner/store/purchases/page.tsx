import type { Metadata } from "next";
import Link from "next/link";
import { Download, Plus } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listPurchaseOrders, listPurchaseReturns, listPurchases, listSuppliers } from "@/lib/os/store/purchases";
import { formatDateTimeIST, formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Store Purchases" };

export default async function StorePurchasesPage({
  searchParams,
}: {
  searchParams: Promise<{ supplierId?: string; status?: string; from?: string; to?: string }>;
}) {
  const user = await requirePermission("store.purchase");
  const sp = await searchParams;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Purchases" desc="Supplier bills and stock inward." />
        <Panel><Empty title="Purchases are not available" hint="Gym account + database configuration is required." /></Panel>
      </div>
    );
  }
  const [rows, suppliers, returns, orders] = await Promise.all([
    listPurchases(user.gymId, {
      supplierId: sp.supplierId || undefined,
      status: sp.status || undefined,
      from: sp.from || undefined,
      to: sp.to || undefined,
      limit: 300,
    }),
    listSuppliers(user.gymId),
    listPurchaseReturns(user.gymId, 30),
    listPurchaseOrders(user.gymId, 100),
  ]);
  const active = rows.filter((r) => r.status !== "cancelled");
  const total = active.reduce((s, r) => s + r.total, 0);
  const due = active.reduce((s, r) => s + r.due, 0);
  const openPo = orders.filter((o) => o.status === "sent" || o.status === "draft" || o.status === "partially_received").length;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Purchases"
        desc="Stock received from suppliers - bills, batches, payments and returns. Create a new purchase entry or receive from a PO."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/purchases/orders" className="os-btn os-btn-secondary os-btn-sm">Purchase orders ({openPo})</Link>
            <Link href="/owner/store/suppliers" className="os-btn os-btn-secondary os-btn-sm">Suppliers</Link>
            <Link href="/owner/store/purchases/new" className="os-btn os-btn-primary os-btn-sm">
              <Plus className="h-3.5 w-3.5" /> New purchase
            </Link>
          </div>
        }
      />

      <StatGrid
        items={[
          { label: "Purchases (filtered)", value: rows.length, hint: `${rows.length - active.length} cancelled` },
          { label: "Purchase value", value: formatINR(total), hint: "Cancelled excluded" },
          { label: "Paid", value: formatINR(total - due), hint: "Settled amount" },
          { label: "Supplier payable", value: formatINR(due), hint: `${active.filter((r) => r.due > 0).length} bills pending` },
        ]}
      />

      <Panel
        title="Purchase bills"
        action={
          <a href={`/api/v1/store/reports/export?kind=purchases&format=csv&from=${sp.from ?? ""}&to=${sp.to ?? ""}&supplierId=${sp.supplierId ?? ""}`} className="os-btn os-btn-ghost os-btn-sm">
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
        }
      >
        <form className="flex flex-wrap items-end gap-2 border-b border-os-line px-4 py-3" action="/owner/store/purchases">
          <select name="supplierId" defaultValue={sp.supplierId ?? ""} className="os-select w-48">
            <option value="">All suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select name="status" defaultValue={sp.status ?? ""} className="os-select w-36">
            <option value="">All status</option>
            <option value="received">Received</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <label className="text-[11px] text-os-muted">From <input type="date" name="from" defaultValue={sp.from ?? ""} className="os-input ml-1 w-36" /></label>
          <label className="text-[11px] text-os-muted">To <input type="date" name="to" defaultValue={sp.to ?? ""} className="os-input ml-1 w-36" /></label>
          <button type="submit" className="os-btn os-btn-secondary os-btn-sm">Filter</button>
          <Link href="/owner/store/purchases" className="os-btn os-btn-ghost os-btn-sm">Reset</Link>
        </form>

        {rows.length === 0 ? (
          <Empty title="any purchase not found" hint="New purchase se pehla supplier bill entry do." />
        ) : (
          <Table head={["Purchase no", "Supplier", "Supplier bill", "Date", "Items", "Total", "Paid", "Due", "Status", ""]}>
            {rows.map((p) => (
              <tr key={p.id} className="hover:bg-os-raised/50">
                <td className="px-4 py-2.5 font-semibold whitespace-nowrap text-os-text">
                  <Link href={`/owner/store/purchases/${p.id}`} className="hover:text-os-accent">{p.purchaseNo}</Link>
                </td>
                <td className="px-4 py-2.5 text-os-secondary">{p.supplierName}</td>
                <td className="px-4 py-2.5 text-[11px] text-os-muted">{p.supplierInvoiceNo ?? "—"}</td>
                <td className="px-4 py-2.5 text-[11.5px] whitespace-nowrap text-os-secondary tabular-nums">{p.purchaseDate}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-secondary">{p.itemCount}</td>
                <td className="px-4 py-2.5 font-medium tabular-nums text-os-text">{formatINR(p.total)}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(p.paid)}</td>
                <td className="px-4 py-2.5 tabular-nums">
                  {p.due > 0 ? <span className="font-semibold text-os-warning">{formatINR(p.due)}</span> : <span className="text-os-muted">—</span>}
                </td>
                <td className="px-4 py-2.5">
                  <Tag tone={p.status === "received" ? "ok" : p.status === "cancelled" ? "bad" : "warn"}>{p.status}</Tag>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Link href={`/owner/store/purchases/${p.id}`} className="text-[11px] font-semibold text-os-accent hover:underline">Open</Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      {returns.length > 0 && (
        <Panel title="Recent purchase returns">
          <Table head={["Return no", "Purchase", "Supplier", "Date", "Total", "Status"]}>
            {returns.map((r) => (
              <tr key={r.id} className="hover:bg-os-raised/50">
                <td className="px-4 py-2.5 font-semibold text-os-text">{r.returnNo}</td>
                <td className="px-4 py-2.5 text-os-secondary">{r.purchaseNo}</td>
                <td className="px-4 py-2.5 text-os-secondary">{r.supplierName}</td>
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{r.returnDate}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-text">{formatINR(r.total)}</td>
                <td className="px-4 py-2.5"><Tag tone={r.status === "completed" ? "ok" : "warn"}>{r.status}</Tag></td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
    </div>
  );
}
