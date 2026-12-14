import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listSuppliers } from "@/lib/os/ops";
import { Empty, ModuleHeader, Panel, Table } from "@/components/os/owner/OwnerModule";
import SupplierForm from "@/components/os/owner/SupplierForm";

export const metadata: Metadata = { title: "Suppliers" };

export default async function SuppliersPage() {
  const user = await requirePermission("inventory.manage");
  const suppliers = user.gymId && isDbConfigured() ? await listSuppliers(user.gymId) : [];

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Suppliers"
        desc="Vendor records, purchase entries and payable tracking. Record purchases from the POS page after receiving stock."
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
          <Table head={["Name", "Phone"]}>
            {suppliers.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-2.5 font-medium text-os-text">{s.name}</td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{s.phone ?? "—"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
