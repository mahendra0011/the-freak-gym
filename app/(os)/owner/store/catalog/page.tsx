import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listBrands, listCategories } from "@/lib/os/store/catalog";
import { Empty, ModuleHeader, Panel } from "@/components/os/owner/OwnerModule";
import CatalogBoard from "@/components/os/store/CatalogBoard";

export const metadata: Metadata = { title: "Store Categories & Brands" };

export default async function StoreCatalogPage() {
  const user = await requirePermission("store.products");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        <ModuleHeader title="Categories & Brands" desc="Store catalog taxonomy." />
        <Panel><Empty title="is not available" hint="Gym account + database configuration is required." /></Panel>
      </div>
    );
  }
  const [categories, brands] = await Promise.all([listCategories(user.gymId), listBrands(user.gymId)]);
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ModuleHeader
        title="Categories & Brands"
        desc="Product groups (Supplements, Accessories, Wear…) aur brands manage do."
        action={<Link href="/owner/store/products" className="os-btn os-btn-secondary os-btn-sm">Back to products</Link>}
      />
      <CatalogBoard categories={categories} brands={brands} />
    </div>
  );
}
