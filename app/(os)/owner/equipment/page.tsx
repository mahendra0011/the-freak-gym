import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listEquipment, listLockers, listProducts } from "@/lib/os/inventory";
import { listMemberOptions } from "@/lib/os/attendance";
import { listSuppliers } from "@/lib/os/ops";
import InventoryBoard from "@/components/os/inventory/InventoryBoard";

export const metadata: Metadata = { title: "Equipment" };

export default async function EquipmentPage() {
  const user = await requirePermission("inventory.manage");

  if (!user.gymId || !isDbConfigured()) {
    return <div className="rounded-2xl border border-os-line bg-os-surface p-6 text-[12px] text-os-muted">Configure the database first.</div>;
  }

  const [equipment, lockers, products, memberOptions, suppliers] = await Promise.all([
    listEquipment(user.gymId),
    listLockers(user.gymId),
    listProducts(user.gymId),
    listMemberOptions(user.gymId),
    listSuppliers(user.gymId),
  ]);

  return (
    <div className="mx-auto max-w-7xl">
      <InventoryBoard
        equipment={equipment}
        lockers={lockers}
        products={products}
        memberOptions={memberOptions}
        suppliers={suppliers}
        initialTab="equipment"
      />
    </div>
  );
}
