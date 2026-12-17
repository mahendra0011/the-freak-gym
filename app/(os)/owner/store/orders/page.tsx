import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listMemberOrders } from "@/lib/os/store/orders";
import { Empty, ModuleHeader, Panel } from "@/components/os/owner/OwnerModule";
import StoreOrdersBoard from "@/components/os/store/StoreOrdersBoard";

export const metadata: Metadata = { title: "Member Store Orders" };

export default async function StoreOrdersPage() {
  const user = await requirePermission("store.pos");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Member Store Orders" desc="Member app se aaye product orders aur payment proofs." />
        <Panel><Empty title="Orders available nahi hain" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const orders = await listMemberOrders(user.gymId);
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Member Store Orders"
        desc="Member app se aaye product orders — payment screenshot verify karke Confirm ya Reject karo."
      />
      <StoreOrdersBoard orders={orders} />
    </div>
  );
}
