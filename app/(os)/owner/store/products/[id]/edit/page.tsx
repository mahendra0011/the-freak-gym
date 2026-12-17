import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getStoreSettings } from "@/lib/os/store/core";
import { listBrands, listCategories } from "@/lib/os/store/catalog";
import { getProduct } from "@/lib/os/store/products";
import { ModuleHeader } from "@/components/os/owner/OwnerModule";
import ProductForm from "@/components/os/store/ProductForm";

export const metadata: Metadata = { title: "Edit Product" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("store.products");
  const { id } = await params;
  if (!user.gymId || !isDbConfigured()) notFound();
  const product = await getProduct(user.gymId, id);
  if (!product) notFound();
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
        title={`Edit — ${product.name}`}
        desc="Pricing, tax, variants aur status update karo. Stock Inventory → Adjustments se change hota hai."
        action={<Link href="/owner/store/products" className="os-btn os-btn-secondary os-btn-sm">Back to products</Link>}
      />
      <ProductForm
        mode="edit"
        product={product}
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
