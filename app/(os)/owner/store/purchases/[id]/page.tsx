import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getPurchase } from "@/lib/os/store/purchases";
import { ModuleHeader } from "@/components/os/owner/OwnerModule";
import PurchaseDetailClient from "@/components/os/store/PurchaseDetailClient";

export const metadata: Metadata = { title: "Purchase Detail" };

export default async function PurchaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("store.purchase");
  const { id } = await params;
  if (!user.gymId || !isDbConfigured()) notFound();
  const [purchase, perms] = await Promise.all([getPurchase(user.gymId, id), currentPermissions(user)]);
  if (!purchase) notFound();
  const canCancel = hasPermission({ role: user.role, perms }, "store.purchase");
  const canReturn = hasPermission({ role: user.role, perms }, "store.purchase");

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ModuleHeader
        title={`Purchase ${purchase.purchaseNo}`}
        desc="Purchase bill, batches, payments aur return/cancel actions."
      />
      <PurchaseDetailClient purchase={purchase} canCancel={canCancel} canReturn={canReturn} />
    </div>
  );
}
