import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getStoreSettings } from "@/lib/os/store/core";
import { resolveStoreActor } from "@/lib/os/store/actor";
import { getSale, hideSaleCost } from "@/lib/os/store/pos";
import { ModuleHeader } from "@/components/os/owner/OwnerModule";
import SaleDetailClient from "@/components/os/store/SaleDetailClient";

export const metadata: Metadata = { title: "Sale Detail" };

export default async function SaleDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const user = await requirePermission("store.pos");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!user.gymId || !isDbConfigured()) notFound();
  const [sale, settings, actor, perms] = await Promise.all([
    getSale(user.gymId, id),
    getStoreSettings(user.gymId),
    resolveStoreActor(user.gymId, user),
    currentPermissions(user),
  ]);
  if (!sale) notFound();
  const canCancel = hasPermission({ role: user.role, perms }, "store.sales.cancel");
  const canRefund = hasPermission({ role: user.role, perms }, "store.sales.refund");
  const canCollect = hasPermission({ role: user.role, perms }, "store.dues.collect");
  const canCost = hasPermission({ role: user.role, perms }, "store.cost.view");

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <ModuleHeader
        title={`Sale ${sale.invoiceNo}`}
        desc="Invoice preview, payment collection, returns and cancellation - all in one place."
      />
      <SaleDetailClient
        sale={canCost ? sale : hideSaleCost(sale)}
        actor={{ userId: actor.userId, role: actor.role }}
        canCancel={canCancel}
        canRefund={canRefund}
        canCollect={canCollect}
        autoPrint={sp.print === "1"}
        store={{
          name: settings.name,
          address: settings.address,
          phone: settings.phone,
          gstin: settings.gstin,
          invoiceFooter: settings.invoiceFooter,
          invoiceTerms: settings.invoiceTerms,
          invoiceShowHsn: settings.invoiceShowHsn,
          logoUrl: settings.logoUrl,
          invoiceLogoOn: settings.invoiceLogoOn,
          invoiceTemplate: settings.invoiceTemplate,
          upiId: settings.upiId,
          upiQrUrl: settings.upiQrUrl,
        }}
      />
    </div>
  );
}
