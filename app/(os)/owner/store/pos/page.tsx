import type { Metadata } from "next";
import Link from "next/link";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getStoreSettings } from "@/lib/os/store/core";
import { resolveStoreActor } from "@/lib/os/store/actor";
import { listHeldBills, posCatalog } from "@/lib/os/store/pos";
import { Empty, ModuleHeader, Panel } from "@/components/os/owner/OwnerModule";
import PosClient from "@/components/os/store/PosClient";

export const metadata: Metadata = { title: "Store POS" };

export default async function StorePosPage({
  searchParams,
}: {
  searchParams: Promise<{ customerId?: string; productId?: string }>;
}) {
  const user = await requirePermission("store.pos");
  const sp = await searchParams;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="POS Billing" desc="Store ka fast billing counter." />
        <Panel>
          <Empty title="POS available nahi hai" hint="Gym account + database configuration zaroori hai." />
        </Panel>
      </div>
    );
  }
  const perms = await currentPermissions(user);
  const canDiscount = hasPermission({ role: user.role, perms }, "store.discount");
  const canCost = hasPermission({ role: user.role, perms }, "store.cost.view");
  const canEdit = hasPermission({ role: user.role, perms }, "store.products");
  const [catalog, held, settings, actor] = await Promise.all([
    posCatalog(user.gymId, "", { includeCost: canCost }),
    listHeldBills(user.gymId, user.id),
    getStoreSettings(user.gymId),
    resolveStoreActor(user.gymId, user),
  ]);
  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <ModuleHeader
        title="POS Billing"
        desc="Product search / barcode scan → cart → split payment, udhaar ya credit note ke saath bill complete karo."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/sales" className="os-btn os-btn-secondary os-btn-sm">Sales</Link>
            <Link href="/owner/store/sales/pending" className="os-btn os-btn-secondary os-btn-sm">Pending dues</Link>
          </div>
        }
      />
      <PosClient
        initialCatalog={catalog}
        initialHeld={held}
        settings={{
          payModes: settings.payModes,
          roundOff: settings.roundOff,
          taxEnabled: settings.taxEnabled,
          upiId: settings.upiId,
          upiQrUrl: settings.upiQrUrl,
          invoiceAutoPrint: settings.invoiceAutoPrint,
          invoiceTemplate: settings.invoiceTemplate,
        }}
        actor={{ role: actor.role, discountLimit: actor.discountLimit }}
        customerId={sp.customerId ?? null}
        productId={sp.productId ?? null}
        canDiscount={canDiscount}
        canCost={canCost}
        canEdit={canEdit}
      />
    </div>
  );
}
