import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getProduct, listProducts } from "@/lib/os/store/products";
import { listPurchaseOrders, listSuppliers } from "@/lib/os/store/purchases";
import { Empty, ModuleHeader, Panel } from "@/components/os/owner/OwnerModule";
import PurchaseOrdersBoard from "@/components/os/store/PurchaseOrdersBoard";

export const metadata: Metadata = { title: "Purchase Orders" };

export default async function StorePurchaseOrdersPage() {
  const user = await requirePermission("store.purchase");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        <ModuleHeader title="Purchase Orders" desc="Supplier ko stock order karo, aane par receive karo." />
        <Panel><Empty title="Available nahi hai" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const gymId = user.gymId;
  const [orders, suppliers, productsList] = await Promise.all([
    listPurchaseOrders(gymId, 100),
    listSuppliers(gymId),
    listProducts(gymId, { status: "active" }),
  ]);
  const products = [];
  for (const p of productsList) {
    let variants: { id: string; name: string }[] = [];
    if (p.hasVariants) {
      const d = await getProduct(gymId, p.id);
      variants = (d?.variants ?? []).filter((v) => v.isActive).map((v) => ({ id: v.id, name: v.name }));
    }
    products.push({ id: p.id, name: p.name, sku: p.sku, gstPercent: p.gstPercent, costPrice: p.avgCost || p.costPrice, hasVariants: p.hasVariants, variants });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ModuleHeader
        title="Purchase Orders"
        desc="Low stock products ke liye supplier ko PO bhejo. Jab maal aaye to 'Receive' se purchase bill banao — PO items pre-filled aayenge."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/purchases" className="os-btn os-btn-secondary os-btn-sm">Purchases</Link>
            <Link href="/owner/store/inventory" className="os-btn os-btn-secondary os-btn-sm">Stock alerts</Link>
          </div>
        }
      />
      <PurchaseOrdersBoard
        orders={orders}
        suppliers={suppliers.filter((s) => s.isActive).map((s) => ({ id: s.id, name: s.name }))}
        products={products}
      />
    </div>
  );
}
