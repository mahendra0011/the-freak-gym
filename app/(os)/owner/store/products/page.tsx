import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listBrands, listCategories } from "@/lib/os/store/catalog";
import { listProducts } from "@/lib/os/store/products";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid } from "@/components/os/owner/OwnerModule";
import ProductsGrid from "@/components/os/store/ProductsGrid";
import ProductsImportExport from "@/components/os/store/ProductsImportExport";

export const metadata: Metadata = { title: "Store Products" };

export default async function StoreProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; categoryId?: string; brandId?: string; status?: string; low?: string; out?: string }>;
}) {
  const user = await requirePermission("store.products");
  const sp = await searchParams;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Products" desc="Store product catalog." />
        <Panel><Empty title="Products available nahi hain" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const perms = await currentPermissions(user);
  const canCost = hasPermission({ role: user.role, perms }, "store.cost.view");
  const canEdit = hasPermission({ role: user.role, perms }, "store.products");
  const [itemsAll, categories, brands] = await Promise.all([
    listProducts(user.gymId, {
      q: sp.q,
      categoryId: sp.categoryId || undefined,
      brandId: sp.brandId || undefined,
      status: sp.status === "inactive" ? "inactive" : sp.status === "all" ? "all" : "active",
      lowStock: sp.low === "1",
    }),
    listCategories(user.gymId),
    listBrands(user.gymId),
  ]);
  const items = sp.out === "1" ? itemsAll.filter((p) => p.stock <= 0) : itemsAll;
  const lowCount = items.filter((p) => p.low).length;
  const stockValue = items.reduce((s, p) => s + p.stock * (p.avgCost || p.costPrice), 0);
  const sellValue = items.reduce((s, p) => s + p.stock * (p.sellingPrice || p.mrp), 0);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Products"
        desc="Store catalog — supplements, accessories, wear. MRP, selling price, GST, variants aur stock yahan se manage karo."
        action={
          <div className="flex flex-wrap gap-2">
            <ProductsImportExport query={{ q: sp.q, categoryId: sp.categoryId, status: sp.status }} />
            <Link href="/owner/store/catalog" className="os-btn os-btn-secondary os-btn-sm">Categories & Brands</Link>
            <Link href="/owner/store/products/new" className="os-btn os-btn-primary os-btn-sm">
              <Plus className="h-3.5 w-3.5" /> Add product
            </Link>
          </div>
        }
      />

      <StatGrid
        items={[
          { label: "Products (filtered)", value: items.length, hint: `${lowCount} low stock` },
          { label: "Selling value", value: formatINR(sellValue), hint: "Stock × selling price" },
          ...(canCost ? [{ label: "Cost value", value: formatINR(stockValue), hint: "Stock × avg cost" }] : []),
          { label: "Categories · Brands", value: `${categories.length} · ${new Set(items.map((p) => p.brandId).filter(Boolean)).size}` },
        ]}
      />

      <Panel title="Catalog">
        <form className="flex flex-wrap items-end gap-2 border-b border-os-line px-4 py-3" action="/owner/store/products">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search name / SKU / barcode" className="os-input w-56" />
          <select name="categoryId" defaultValue={sp.categoryId ?? ""} className="os-select w-44">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select name="status" defaultValue={sp.status ?? "active"} className="os-select w-36">
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All status</option>
          </select>
          <select name="brandId" defaultValue={sp.brandId ?? ""} className="os-select w-40">
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-[12px] text-os-secondary">
            <input type="checkbox" name="low" value="1" defaultChecked={sp.low === "1"} className="h-3.5 w-3.5" /> Low stock only
          </label>
          <label className="inline-flex items-center gap-1.5 text-[12px] text-os-secondary">
            <input type="checkbox" name="out" value="1" defaultChecked={sp.out === "1"} className="h-3.5 w-3.5" /> Out of stock
          </label>
          <button type="submit" className="os-btn os-btn-secondary os-btn-sm">Filter</button>
          <Link href="/owner/store/products" className="os-btn os-btn-ghost os-btn-sm">Reset</Link>
        </form>

        <ProductsGrid items={items} canCost={canCost} canEdit={canEdit} />
      </Panel>
    </div>
  );
}
