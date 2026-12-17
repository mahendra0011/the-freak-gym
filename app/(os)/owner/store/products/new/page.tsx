import type { Metadata } from "next";
import Link from "next/link";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getStoreSettings } from "@/lib/os/store/core";
import { listBrands, listCategories } from "@/lib/os/store/catalog";
import { Empty, ModuleHeader, Panel } from "@/components/os/owner/OwnerModule";
import ProductForm from "@/components/os/store/ProductForm";

export const metadata: Metadata = { title: "Add Product" };

export default async function NewProductPage() {
  const user = await requirePermission("store.products");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-5xl space-y-5">
        <ModuleHeader title="Add Product" desc="Naya store product banao." />
        <Panel><Empty title="Available nahi hai" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const perms = await currentPermissions(user);
  const canCost = hasPermission({ role: user.role, perms }, "store.cost.view");
  const [categories, brands, settings] = await Promise.all([
    listCategories(user.gymId),
    listBrands(user.gymId),
    getStoreSettings(user.gymId),
  ]);
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <ModuleHeader
        title="Add Product"
        desc="Basic details, pricing, GST aur opening stock (batch/expiry ke saath) bharo. Variants baad mein bhi add kar sakte ho."
        action={<Link href="/owner/store/catalog" className="os-btn os-btn-secondary os-btn-sm">Manage Categories & Brands</Link>}
      />
      <ProductForm
        mode="create"
        categories={categories}
        brands={brands}
        canCost={canCost}
        defaults={{
          taxInclusive: settings.taxInclusiveDefault,
          allowNegativeStock: settings.allowNegativeStock,
          reorderLevel: settings.defaultReorderLevel,
        }}
      />
    </div>
  );
}
