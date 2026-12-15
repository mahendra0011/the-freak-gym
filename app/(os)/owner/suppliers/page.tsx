import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listSupplierPayables } from "@/lib/os/ops";
import { formatDateIST, formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, Table } from "@/components/os/owner/OwnerModule";
import SupplierForm from "@/components/os/owner/SupplierForm";

export const metadata: Metadata = { title: "Suppliers" };

export default async function SuppliersPage() {
  const user = await requirePermission("inventory.manage");
  const suppliers = user.gymId && isDbConfigured() ? await listSupplierPayables(user.gymId) : [];

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Suppliers"
        desc="Vendor records with purchase totals (qty × cost) for payable tracking. Record purchases from the POS page after receiving stock, and pick the supplier there."
        action={
          <Link href="/owner/inventory" className="os-btn os-btn-secondary os-btn-sm">
            Inventory / POS
          </Link>
        }
      />
      <SupplierForm />
      <Panel title={`Vendors (${suppliers.length})`}>
        {suppliers.length === 0 ? (
          <Empty title="No suppliers yet" hint="Add your first vendor with the form above — supplements, equipment or housekeeping." />
        ) : (
          <Table head={["Name", "Phone", "Purchases", "Purchases total", "Last purchase"]}>
            {suppliers.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-2.5 font-medium text-os-text">{s.name}</td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{s.phone ?? "—"}</td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{s.purchasesCount}</td>
                <td className="px-4 py-2.5 text-os-text tabular-nums">{formatINR(s.purchasesTotal)}</td>
                <td className="px-4 py-2.5 text-os-secondary">{s.lastPurchase ? formatDateIST(s.lastPurchase) : "—"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
