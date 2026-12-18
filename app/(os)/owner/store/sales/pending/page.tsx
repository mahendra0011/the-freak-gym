import type { Metadata } from "next";
import Link from "next/link";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listSales } from "@/lib/os/store/pos";
import { getDuesReport } from "@/lib/os/store/reports";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid } from "@/components/os/owner/OwnerModule";
import PendingDuesBoard from "@/components/os/store/PendingDuesBoard";

export const metadata: Metadata = { title: "Pending Dues — Store" };

export default async function StorePendingDuesPage() {
  const user = await requirePermission("store.dues.collect");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Pending Dues" desc="Customer credit dues and recovery." />
        <Panel><Empty title="Dues are not available" hint="Gym account + database configuration is required." /></Panel>
      </div>
    );
  }
  const [bills, customers, perms] = await Promise.all([
    listSales(user.gymId, { pendingOnly: true, limit: 500 }),
    getDuesReport(user.gymId),
    currentPermissions(user),
  ]);
  const canCollect = hasPermission({ role: user.role, perms }, "store.dues.collect");
  const total = customers.reduce((s, c) => s + c.due, 0);
  const overdue = customers.reduce((s, c) => s + c.d31_60 + c.d60plus, 0);
  const overLimit = customers.filter((c) => c.creditLimit > 0 && c.due > c.creditLimit).length;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Pending Dues"
        desc="Store credit (khata) bills - customer-wise ageing, WhatsApp reminder and payment collection."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/sales" className="os-btn os-btn-secondary os-btn-sm">All sales</Link>
            <Link href="/owner/store/pos" className="os-btn os-btn-primary os-btn-sm">New bill</Link>
          </div>
        }
      />
      <StatGrid
        items={[
          { label: "Total pending", value: formatINR(total), hint: `${customers.length} customers · ${bills.length} bills` },
          { label: "Overdue 30d+", value: formatINR(overdue), hint: "31+ days past due date" },
          { label: "Over credit limit", value: overLimit, hint: "Credit limit cross kar chuke" },
          { label: "Collected (via this page)", value: "-", hint: "Updates as soon as payment is collected" },
        ]}
      />
      <PendingDuesBoard bills={bills} customers={customers} canCollect={canCollect} />
    </div>
  );
}
