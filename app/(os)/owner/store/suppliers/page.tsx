import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listSupplierPayments, listSuppliers } from "@/lib/os/store/purchases";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid } from "@/components/os/owner/OwnerModule";
import SuppliersBoard from "@/components/os/store/SuppliersBoard";

export const metadata: Metadata = { title: "Store Suppliers" };

export default async function StoreSuppliersPage() {
  const user = await requirePermission("store.suppliers");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Suppliers" desc="Vendors, payables aur payments." />
        <Panel><Empty title="Suppliers available nahi hain" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const [suppliers, payments] = await Promise.all([
    listSuppliers(user.gymId),
    listSupplierPayments(user.gymId, { limit: 60 }),
  ]);
  const due = suppliers.reduce((s, x) => s + x.due, 0);
  const advance = suppliers.reduce((s, x) => s + x.advance, 0);
  const withDue = suppliers.filter((s) => s.outstanding > 0.005).length;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Suppliers & Payables"
        desc="Vendors ki list, unka payable/advance aur payment records. Naya purchase entry Suppliers page se ya Purchases se karo."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/purchases" className="os-btn os-btn-secondary os-btn-sm">Purchases</Link>
            <Link href="/owner/store/purchases/new" className="os-btn os-btn-primary os-btn-sm">New purchase</Link>
          </div>
        }
      />
      <StatGrid
        items={[
          { label: "Suppliers", value: suppliers.length, hint: `${withDue} with payable` },
          { label: "Total payable", value: formatINR(due), hint: "Unpaid purchase bills" },
          { label: "Advances", value: formatINR(advance), hint: "Unallocated supplier payments" },
          { label: "Net outstanding", value: formatINR(due - advance), hint: "Payable minus advances" },
        ]}
      />
      <SuppliersBoard suppliers={suppliers} payments={payments} />
    </div>
  );
}
