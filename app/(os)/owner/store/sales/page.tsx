import type { Metadata } from "next";
import Link from "next/link";
import { Download, Plus } from "lucide-react";
import { eq } from "drizzle-orm";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { staff, users } from "@/lib/db/schema";
import { listSales } from "@/lib/os/store/pos";
import { formatDateTimeIST, formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Store Sales" };

const STATUSES = ["", "paid", "partial", "due", "cancelled"] as const;
const PAY_MODES = ["cash", "upi", "card", "netbanking", "cheque", "online", "store_credit"] as const;

export default async function StoreSalesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; from?: string; to?: string; createdBy?: string; mode?: string }>;
}) {
  const user = await requirePermission("store.pos");
  const sp = await searchParams;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Sales" desc="Store bills aur invoices." />
        <Panel><Empty title="Sales available nahi hain" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const status = STATUSES.includes(sp.status as (typeof STATUSES)[number]) ? sp.status : "";
  const mode = PAY_MODES.includes(sp.mode as (typeof PAY_MODES)[number]) ? sp.mode! : "";
  const staffList = await withTenant(user.gymId, (tx) =>
    tx
      .select({ id: users.id, name: users.name })
      .from(staff)
      .innerJoin(users, eq(users.id, staff.userId))
      .where(eq(staff.gymId, user.gymId as string))
  );
  const rowsAll = await listSales(user.gymId, {
    q: sp.q,
    status: status || undefined,
    from: sp.from || undefined,
    to: sp.to || undefined,
    createdBy: sp.createdBy || undefined,
    limit: 300,
  });
  const rows = mode ? rowsAll.filter((r) => r.paymentModes.toLowerCase().split(",").map((x) => x.trim()).includes(mode)) : rowsAll;
  const active = rows.filter((r) => r.status !== "cancelled");
  const net = active.reduce((s, r) => s + r.total, 0);
  const due = active.reduce((s, r) => s + r.due, 0);
  const qs = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    const merged = { q: sp.q, status: sp.status, from: sp.from, to: sp.to, createdBy: sp.createdBy, mode: sp.mode, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `/owner/store/sales?${s}` : "/owner/store/sales";
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Sales"
        desc="Store ke saare bills — paid, partial, udhaar aur cancelled. Invoice kholne ke liye bill number par click karo."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/sales/pending" className="os-btn os-btn-secondary os-btn-sm">Pending dues</Link>
            <Link href="/owner/store/sales/returns" className="os-btn os-btn-secondary os-btn-sm">Returns</Link>
            <Link href="/owner/store/pos" className="os-btn os-btn-primary os-btn-sm">
              <Plus className="h-3.5 w-3.5" /> New bill
            </Link>
          </div>
        }
      />

      <StatGrid
        items={[
          { label: "Bills (filtered)", value: rows.length, hint: `${rows.length - active.length} cancelled` },
          { label: "Net sales", value: formatINR(net), hint: "Cancelled bills excluded" },
          { label: "Collected", value: formatINR(net - due), hint: "Paid amount" },
          { label: "Pending dues", value: formatINR(due), hint: `${active.filter((r) => r.due > 0).length} bills` },
        ]}
      />

      <Panel
        title="Bills"
        action={
          <a href={`/api/v1/store/reports/export?kind=sales&format=csv&from=${sp.from ?? ""}&to=${sp.to ?? ""}`} className="os-btn os-btn-ghost os-btn-sm">
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
        }
      >
        <form className="flex flex-wrap items-end gap-2 border-b border-os-line px-4 py-3" action="/owner/store/sales">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Invoice no / customer / phone" className="os-input w-56" />
          <select name="status" defaultValue={status} className="os-select w-36">
            <option value="">All status</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="due">Due</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select name="createdBy" defaultValue={sp.createdBy ?? ""} className="os-select w-40">
            <option value="">All cashiers</option>
            {staffList.map((s) => (
              <option key={s.id} value={s.id}>{s.name ?? "Staff"}</option>
            ))}
          </select>
          <select name="mode" defaultValue={mode} className="os-select w-32">
            <option value="">All modes</option>
            {PAY_MODES.map((m) => (
              <option key={m} value={m}>{m === "upi" ? "UPI" : m === "netbanking" ? "Netbanking" : m[0].toUpperCase() + m.slice(1)}</option>
            ))}
          </select>
          <label className="text-[11px] text-os-muted">From <input type="date" name="from" defaultValue={sp.from ?? ""} className="os-input ml-1 w-36" /></label>
          <label className="text-[11px] text-os-muted">To <input type="date" name="to" defaultValue={sp.to ?? ""} className="os-input ml-1 w-36" /></label>
          <button type="submit" className="os-btn os-btn-secondary os-btn-sm">Filter</button>
          <Link href="/owner/store/sales" className="os-btn os-btn-ghost os-btn-sm">Reset</Link>
          <div className="ml-auto flex gap-1">
            {["", "paid", "due"].map((s) => (
              <Link key={s || "all"} href={qs({ status: s || undefined })} className={`os-btn os-btn-sm ${status === s ? "os-btn-primary" : "os-btn-ghost"}`}>
                {s === "" ? "All" : s === "due" ? "Unpaid" : "Paid"}
              </Link>
            ))}
          </div>
        </form>

        {rows.length === 0 ? (
          <Empty title="Koi bill nahi mila" hint="Filter badlo ya POS se pehla bill banao." />
        ) : (
          <Table head={["Invoice", "Customer", "Items", "Total", "Paid", "Due", "Mode", "Status", "Cashier", "When"]}>
            {rows.map((s) => (
              <tr key={s.id} className="hover:bg-os-raised/50">
                <td className="px-4 py-2.5 font-semibold whitespace-nowrap text-os-text">
                  <Link href={`/owner/store/sales/${s.id}`} className="hover:text-os-accent">{s.invoiceNo}</Link>
                </td>
                <td className="px-4 py-2.5 text-os-secondary">{s.customerName ?? "Walk-in"}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-secondary">{s.itemCount}</td>
                <td className="px-4 py-2.5 font-medium tabular-nums text-os-text">{formatINR(s.total)}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(s.paid)}</td>
                <td className="px-4 py-2.5 tabular-nums">
                  {s.due > 0 ? <span className="font-semibold text-os-warning">{formatINR(s.due)}</span> : <span className="text-os-muted">—</span>}
                </td>
                <td className="px-4 py-2.5 text-[11px] text-os-muted uppercase">{s.paymentModes || "—"}</td>
                <td className="px-4 py-2.5">
                  <Tag tone={s.status === "paid" ? "ok" : s.status === "cancelled" ? "bad" : "warn"}>{s.status}</Tag>
                </td>
                <td className="px-4 py-2.5 text-[11px] text-os-muted">{s.createdByName ?? "—"}</td>
                <td className="px-4 py-2.5 text-[11px] whitespace-nowrap text-os-muted">{formatDateTimeIST(s.createdAt)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
