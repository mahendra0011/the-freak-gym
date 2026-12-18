import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listBrands, listCategories } from "@/lib/os/store/catalog";
import { countTrashProducts, listProducts } from "@/lib/os/store/products";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid } from "@/components/os/owner/OwnerModule";
import ProductsGrid from "@/components/os/store/ProductsGrid";
import ProductsImportExport from "@/components/os/store/ProductsImportExport";
import ProductsTrashTable from "@/components/os/store/ProductsTrashTable";

export const metadata: Metadata = { title: "Store Products" };

const SORTS = ["name", "newest", "stock", "price"] as const;
type SortKey = (typeof SORTS)[number];

export default async function StoreProductsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    categoryId?: string;
    brandId?: string;
    status?: string;
    low?: string;
    out?: string;
    member?: string;
    sort?: string;
    trash?: string;
  }>;
}) {
  const user = await requirePermission("store.products");
  const sp = await searchParams;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Products" desc="Store product catalog." />
        <Panel>
          <Empty title="Products not available" hint="Gym account + database configuration is required." />
        </Panel>
      </div>
    );
  }
  const perms = await currentPermissions(user);
  const canCost = hasPermission({ role: user.role, perms }, "store.cost.view");
  const canEdit = hasPermission({ role: user.role, perms }, "store.products");
  const trashMode = sp.trash === "1";
  const sort: SortKey = SORTS.includes(sp.sort as SortKey) ? (sp.sort as SortKey) : "name";
  const memberFilter = sp.member === "visible" || sp.member === "hidden" ? sp.member : undefined;
  const [itemsAll, categories, brands, trashCount] = await Promise.all([
    listProducts(
      user.gymId,
      trashMode
        ? { trash: true, q: sp.q }
        : {
            q: sp.q,
            categoryId: sp.categoryId || undefined,
            brandId: sp.brandId || undefined,
            status: sp.status === "inactive" ? "inactive" : sp.status === "all" ? "all" : "active",
            lowStock: sp.low === "1",
            memberVisibility: memberFilter,
            sort,
          }
    ),
    listCategories(user.gymId),
    listBrands(user.gymId),
    countTrashProducts(user.gymId),
  ]);

  if (trashMode) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader
          title="Products — Trash"
          desc="Deleted products stay here until restored. Old bills and stock history stay safe."
          action={
            <Link href="/owner/store/products" className="os-btn os-btn-secondary os-btn-sm">
              Back to products
            </Link>
          }
        />
        <Panel title={`Trash (${itemsAll.length})`}>
          <form className="flex flex-wrap items-end gap-2 border-b border-os-line px-4 py-3" action="/owner/store/products">
            <input type="hidden" name="trash" value="1" />
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Search name / SKU / barcode" className="os-input w-64" />
            <button type="submit" className="os-btn os-btn-secondary os-btn-sm">
              Search
            </button>
            <Link href="/owner/store/products?trash=1" className="os-btn os-btn-ghost os-btn-sm">
              Reset
            </Link>
          </form>
          <ProductsTrashTable items={itemsAll} />
        </Panel>
      </div>
    );
  }

  const items = sp.out === "1" ? itemsAll.filter((p) => p.stock <= 0) : itemsAll;
  const lowCount = items.filter((p) => p.low).length;
  const activeCount = items.filter((p) => p.status === "active").length;
  const memberVisible = items.filter((p) => p.status === "active" && p.showInMemberApp).length;
  const stockValue = items.reduce((s, p) => s + p.stock * (p.avgCost || p.costPrice), 0);
  const sellValue = items.reduce((s, p) => s + p.stock * (p.sellingPrice || p.mrp), 0);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Products"
        desc="Store catalog — supplements, accessories, apparel. Manage MRP, selling price, GST, variants and stock from here."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/products?trash=1" className="os-btn os-btn-secondary os-btn-sm">
              <Trash2 className="h-3.5 w-3.5" /> Trash ({trashCount})
            </Link>
            <ProductsImportExport query={{ q: sp.q, categoryId: sp.categoryId, status: sp.status }} />
            <Link href="/owner/store/catalog" className="os-btn os-btn-secondary os-btn-sm">
              Categories &amp; Brands
            </Link>
            <Link href="/owner/store/products/new" className="os-btn os-btn-primary os-btn-sm">
              <Plus className="h-3.5 w-3.5" /> Add product
            </Link>
          </div>
        }
      />

      <StatGrid
        items={[
          { label: "Products (filtered)", value: items.length, hint: `${activeCount} active · ${lowCount} low stock` },
          { label: "Member app visible", value: memberVisible, hint: `${items.length - memberVisible} not shown to members` },
          { label: "Selling value", value: formatINR(sellValue), hint: "Stock × selling price" },
          ...(canCost ? [{ label: "Cost value", value: formatINR(stockValue), hint: "Stock × avg cost" }] : []),
        ]}
      />

      <Panel title="Catalog">
        <form className="flex flex-wrap items-end gap-2 border-b border-os-line px-4 py-3" action="/owner/store/products">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search name / SKU / barcode" className="os-input w-56" />
          <select name="categoryId" defaultValue={sp.categoryId ?? ""} className="os-select w-44">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select name="status" defaultValue={sp.status ?? "active"} className="os-select w-36">
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All status</option>
          </select>
          <select name="member" defaultValue={memberFilter ?? ""} className="os-select w-44" aria-label="Member app visibility">
            <option value="">Member app: all</option>
            <option value="visible">Visible in member app</option>
            <option value="hidden">Hidden from member app</option>
          </select>
          <select name="sort" defaultValue={sort} className="os-select w-40" aria-label="Sort products">
            <option value="name">Sort: Name A-Z</option>
            <option value="newest">Sort: Newest first</option>
            <option value="stock">Sort: Stock low-high</option>
            <option value="price">Sort: Price high-low</option>
          </select>
          <select name="brandId" defaultValue={sp.brandId ?? ""} className="os-select w-40">
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-[12px] text-os-secondary">
            <input type="checkbox" name="low" value="1" defaultChecked={sp.low === "1"} className="h-3.5 w-3.5" /> Low stock only
          </label>
          <label className="inline-flex items-center gap-1.5 text-[12px] text-os-secondary">
            <input type="checkbox" name="out" value="1" defaultChecked={sp.out === "1"} className="h-3.5 w-3.5" /> Out of stock
          </label>
          <button type="submit" className="os-btn os-btn-secondary os-btn-sm">
            Filter
          </button>
          <Link href="/owner/store/products" className="os-btn os-btn-ghost os-btn-sm">
            Reset
          </Link>
        </form>

        <ProductsGrid items={items} canCost={canCost} canEdit={canEdit} categories={categories} brands={brands} />
      </Panel>
    </div>
  );
}
