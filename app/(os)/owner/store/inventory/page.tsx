import type { Metadata } from "next";
import Link from "next/link";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getStoreSettings } from "@/lib/os/store/core";
import { getProduct, listProducts } from "@/lib/os/store/products";
import {
  listAdjustments,
  listBatches,
  listMovements,
  listStockCounts,
} from "@/lib/os/store/inventory";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table } from "@/components/os/owner/OwnerModule";
import InventoryBoard, { type InvProductOption } from "@/components/os/store/InventoryBoard";

export const metadata: Metadata = { title: "Store Inventory" };

export default async function StoreInventoryPage() {
  const user = await requirePermission("store.products");
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Stock & Inventory" desc="Batches, expiry, adjustments aur stock ledger." />
        <Panel><Empty title="Inventory available nahi hai" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const gymId = user.gymId;
  const perms = await currentPermissions(user);
  const canCost = hasPermission({ role: user.role, perms }, "store.cost.view");
  const canAdjust = hasPermission({ role: user.role, perms }, "store.stock.adjust");
  const canCount = hasPermission({ role: user.role, perms }, "store.stock.count");
  const [productsList, batches, movements, adjustments, counts, settings] = await Promise.all([
    listProducts(gymId, { status: "all" }, undefined),
    listBatches(gymId, { onlyAvailable: true, limit: 1000 }),
    listMovements(gymId, { limit: 200 }),
    listAdjustments(gymId, 60),
    listStockCounts(gymId, 40),
    getStoreSettings(gymId),
  ]);

  // variant-aware product options for adjustment/count forms
  const options: InvProductOption[] = [];
  for (const p of productsList) {
    if (p.status !== "active") continue;
    let variants: InvProductOption["variants"] = [];
    if (p.hasVariants) {
      const detail = await getProduct(gymId, p.id);
      variants = (detail?.variants ?? [])
        .filter((v) => v.isActive)
        .map((v) => ({ id: v.id, name: v.name, stock: v.stock }));
    }
    options.push({
      id: p.id,
      name: p.name,
      sku: p.sku,
      stock: p.stock,
      unit: p.unit,
      reorderLevel: p.reorderLevel,
      hasVariants: p.hasVariants,
      variants,
    });
  }

  const low = productsList.filter((p) => p.status === "active" && p.low);
  const out = low.filter((p) => p.stock <= 0);
  const costValue = batches.reduce((s, b) => s + b.qtyAvailable * b.costPrice, 0);
  const sellValue = productsList.reduce((s, p) => s + Math.max(0, p.stock) * (p.sellingPrice || p.mrp), 0);

  // Stock ledger vs live batch quantities reconciliation (audit view)
  const batchByProduct = new Map<string, number>();
  for (const b of batches) batchByProduct.set(b.productId, (batchByProduct.get(b.productId) ?? 0) + b.qtyAvailable);
  const drift = productsList
    .map((p) => {
      const batchQty = Math.round((batchByProduct.get(p.id) ?? 0) * 1000) / 1000;
      return { id: p.id, name: p.name, sku: p.sku, stock: p.stock, batchQty, diff: Math.round((p.stock - batchQty) * 1000) / 1000 };
    })
    .filter((x) => Math.abs(x.diff) > 0.0005);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Stock & Inventory"
        desc="Batch-wise stock (FEFO), expiry alerts, damage/loss adjustments aur physical count — sab ek jagah."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/products" className="os-btn os-btn-secondary os-btn-sm">Products</Link>
            <Link href="/owner/store/purchases/new" className="os-btn os-btn-primary os-btn-sm">New purchase</Link>
          </div>
        }
      />

      <StatGrid
        items={[
          { label: "Live batches", value: batches.length, hint: `${batches.reduce((s, b) => s + b.qtyAvailable, 0)} total qty` },
          { label: "Low stock", value: low.length, hint: `${out.length} out of stock` },
          { label: "Selling value", value: formatINR(sellValue), hint: "Stock × selling price" },
          ...(canCost ? [{ label: "Stock value (cost)", value: formatINR(costValue), hint: "Batch qty × landed cost" }] : []),
        ]}
      />

      {low.length > 0 && (
        <Panel title="Low stock alerts" action={<Link href="/owner/store/products?low=1" className="text-[11px] font-semibold text-os-accent hover:underline">View all</Link>}>
          <div className="flex flex-wrap gap-2 p-3">
            {low.slice(0, 12).map((p) => (
              <span key={p.id} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${p.stock <= 0 ? "border-os-danger/30 bg-os-danger-soft text-os-danger" : "border-os-warning/30 bg-os-warning-soft text-os-warning"}`}>
                {p.name} · {p.stock} {p.unit} (reorder @ {p.reorderLevel})
              </span>
            ))}
          </div>
        </Panel>
      )}

      {drift.length > 0 && (
        <Panel
          title={`Stock vs batch mismatch (${drift.length})`}
          action={<span className="text-[11px] text-os-muted">Audit view — product stock ledger aur live batches match nahi kar rahe</span>}
        >
          <Table head={["Product", "SKU", "Product stock", "Batch qty", "Drift"]}>
            {drift.slice(0, 20).map((d) => (
              <tr key={d.id} className="border-b border-os-line/60">
                <td className="px-4 py-2.5 font-medium text-os-text">{d.name}</td>
                <td className="px-4 py-2.5 text-[11px] text-os-muted tabular-nums">{d.sku ?? "—"}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{d.stock}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{d.batchQty}</td>
                <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${d.diff > 0 ? "text-os-warning" : "text-os-danger"}`}>
                  {d.diff > 0 ? "+" : ""}{d.diff}
                </td>
              </tr>
            ))}
          </Table>
          {drift.length > 20 && <p className="px-4 py-2 text-[11px] text-os-muted">+{drift.length - 20} more…</p>}
        </Panel>
      )}

      <InventoryBoard
        products={options}
        batches={batches}
        movements={movements}
        adjustments={adjustments}
        counts={counts}
        canCost={canCost}
        canAdjust={canAdjust}
        canCount={canCount}
        largeAdjustmentQty={settings.largeAdjustmentQty}
      />
    </div>
  );
}
