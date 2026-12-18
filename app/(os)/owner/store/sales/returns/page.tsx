import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listSaleReturns } from "@/lib/os/store/pos";
import { getReturnsReport } from "@/lib/os/store/reports";
import { formatDateTimeIST, formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Sale Returns" };

export default async function StoreReturnsPage() {
  const user = await requirePermission("store.pos");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Sale Returns" desc="Returns, refunds and credit notes." />
        <Panel><Empty title="Returns are not available" hint="Gym account + database configuration is required." /></Panel>
      </div>
    );
  }
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const [returns, report] = await Promise.all([
    listSaleReturns(user.gymId, { limit: 200 }),
    getReturnsReport(user.gymId, from, to),
  ]);
  const mtdTotal = report.reduce((s, r) => s + r.total, 0);
  const mtdRefunded = report.reduce((s, r) => s + r.refunded, 0);
  const mtdRestored = report.reduce((s, r) => s + r.restored, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Sale Returns"
        desc="Record of every return - which item came back, how much was refunded and how much was adjusted against old dues. Create a new return from the sale invoice page."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/sales" className="os-btn os-btn-secondary os-btn-sm">All sales</Link>
            <a href="/api/v1/store/reports/export?kind=returns&format=csv" className="os-btn os-btn-secondary os-btn-sm">
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
          </div>
        }
      />
      <StatGrid
        items={[
          { label: "Returns (all time)", value: returns.length, hint: `${report.reduce((s, r) => s + r.returns, 0)} this month` },
          { label: "Return value (this month)", value: formatINR(mtdTotal), hint: "Taxable + tax" },
          { label: "Refunded (this month)", value: formatINR(mtdRefunded), hint: `${formatINR(mtdRestored)} adjusted against due` },
          { label: "MTD window", value: `${from.slice(5)} → ${to.slice(5)}` },
        ]}
      />

      <Panel title="Returns">
        {returns.length === 0 ? (
          <Empty title="No returns yet" hint="Open the sale invoice page and use 'Return items' to process a return." />
        ) : (
          <Table head={["Return no", "Invoice", "Customer", "Refund mode", "Return value", "Refunded", "Due adjusted", "Credit note", "Status", "When"]}>
            {returns.map((r) => (
              <tr key={r.id} className="hover:bg-os-raised/50">
                <td className="px-4 py-2.5 font-semibold whitespace-nowrap text-os-text">{r.returnNo}</td>
                <td className="px-4 py-2.5">
                  <Link href={`/owner/store/sales/${r.saleId}`} className="font-medium text-os-accent hover:underline">{r.invoiceNo}</Link>
                </td>
                <td className="px-4 py-2.5 text-os-secondary">{r.customerName ?? "Walk-in"}</td>
                <td className="px-4 py-2.5 text-[11px] text-os-secondary uppercase">{r.refundMode.replace(/_/g, " ")}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-text">{formatINR(r.total)}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.refundAmount)}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.restoreDue > 0 ? formatINR(r.restoreDue) : "—"}</td>
                <td className="px-4 py-2.5 text-[11px] text-os-muted">{r.creditNoteId ? "Yes" : "—"}</td>
                <td className="px-4 py-2.5"><Tag tone={r.status === "completed" ? "ok" : "warn"}>{r.status}</Tag></td>
                <td className="px-4 py-2.5 text-[11px] whitespace-nowrap text-os-muted">{formatDateTimeIST(r.createdAt)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
