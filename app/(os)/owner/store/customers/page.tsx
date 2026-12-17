import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listCustomers } from "@/lib/os/store/pos";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid } from "@/components/os/owner/OwnerModule";
import CustomersBoard from "@/components/os/store/CustomersBoard";

export const metadata: Metadata = { title: "Store Customers" };

export default async function StoreCustomersPage() {
  const user = await requirePermission("store.customers");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Customers" desc="Store customers, credit limits aur outstanding." />
        <Panel><Empty title="Customers available nahi hain" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const customers = await listCustomers(user.gymId, { limit: 500 });
  const members = customers.filter((c) => c.customerType === "member").length;
  const outstanding = customers.reduce((s, c) => s + c.outstanding, 0);
  const purchases = customers.reduce((s, c) => s + c.totalPurchases, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Store Customers"
        desc="Store ke customers (gym members + walk-in) — credit limit, outstanding aur purchase history."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/sales/pending" className="os-btn os-btn-secondary os-btn-sm">Pending dues</Link>
            <Link href="/owner/store/pos" className="os-btn os-btn-primary os-btn-sm">Open POS</Link>
          </div>
        }
      />
      <StatGrid
        items={[
          { label: "Store customers", value: customers.length, hint: `${members} members · ${customers.length - members} walk-in` },
          { label: "Total purchases", value: formatINR(purchases), hint: "Lifetime, cancelled excluded" },
          { label: "Outstanding udhaar", value: formatINR(outstanding), hint: `${customers.filter((c) => c.outstanding > 0.005).length} customers` },
          { label: "With credit limit", value: customers.filter((c) => c.creditLimit > 0).length, hint: "Udhaar eligible" },
        ]}
      />
      <CustomersBoard customers={customers} />
    </div>
  );
}
