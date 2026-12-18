import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getStoreSettings } from "@/lib/os/store/core";
import { listBrands, listCategories } from "@/lib/os/store/catalog";
import {
  getProduct,
  listProductReviewsForAdmin,
  productSalesStats,
} from "@/lib/os/store/products";
import { listMovements } from "@/lib/os/store/inventory";
import { formatDateTimeIST, formatINR } from "@/lib/os/format";
import { ModuleHeader, Panel, StatGrid, Table } from "@/components/os/owner/OwnerModule";
import ProductForm from "@/components/os/store/ProductForm";
import ProductDeleteButton from "@/components/os/store/ProductDeleteButton";
import MemberVisibilityToggle from "@/components/os/store/MemberVisibilityToggle";
import ProductReviewsAdmin from "@/components/os/store/ProductReviewsAdmin";

export const metadata: Metadata = { title: "Edit Product" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("store.products");
  const { id } = await params;
  if (!user.gymId || !isDbConfigured()) notFound();
  const product = await getProduct(user.gymId, id);
  if (!product) notFound();
  const perms = await currentPermissions(user);
  const canCost = hasPermission({ role: user.role, perms }, "store.cost.view");
  const [categories, brands, settings, movements, stats, reviews] = await Promise.all([
    listCategories(user.gymId),
    listBrands(user.gymId),
    getStoreSettings(user.gymId),
    listMovements(user.gymId, { productId: id, limit: 15 }),
    productSalesStats(user.gymId, id),
    listProductReviewsForAdmin(user.gymId, id),
  ]);
  const selling = product.sellingPrice || product.mrp;
  const unitCost = product.avgCost > 0 ? product.avgCost : product.costPrice;
  const marginPct = canCost && unitCost > 0 && selling > 0 ? Math.round(((selling - unitCost) / selling) * 100) : null;
  const memberVisible = product.status === "active" && product.showInMemberApp;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <ModuleHeader
        title={`Edit — ${product.name}`}
        desc="Update pricing, tax, variants and status. Stock is changed from Inventory → Adjustments or Stock Count."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/owner/store/products" className="os-btn os-btn-secondary os-btn-sm">
              Back to products
            </Link>
            <MemberVisibilityToggle
              id={product.id}
              name={product.name}
              showInMemberApp={product.showInMemberApp}
              active={product.status === "active"}
              withLabel
            />
            <ProductDeleteButton id={product.id} name={product.name} label variant="danger" redirectTo="/owner/store/products" />
          </div>
        }
      />

      {!memberVisible && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-os-warning/30 bg-os-warning-soft px-3 py-2 text-[12px] text-os-warning">
          <span>
            {product.status !== "active"
              ? "This product is inactive, so members cannot see or order it."
              : "This product is hidden from the member app. Turn on “Show in member app” to make it available to members."}
          </span>
          <Link href={`/owner/store/products/${product.id}/edit?focus=member`} className="font-semibold underline">
            Open product settings
          </Link>
        </div>
      )}

      <StatGrid
        items={[
          {
            label: "Units sold (30 days)",
            value: stats.units30,
            hint: `${stats.orders30} order(s) · ${stats.unitsTotal} all time`,
          },
          {
            label: "Revenue (30 days)",
            value: formatINR(stats.revenue30),
            hint: `${formatINR(stats.revenueTotal)} all time`,
          },
          {
            label: "Stock on hand",
            value: `${product.stock} ${product.unit}`,
            hint: product.stock <= 0 ? "Out of stock" : product.low ? `Low stock · reorder at ${product.reorderLevel}` : `Reorder at ${product.reorderLevel}`,
          },
          {
            label: "Stock value (selling)",
            value: formatINR(product.stock * selling),
            hint: canCost ? `Cost value ${formatINR(product.stock * unitCost)}${marginPct != null ? ` · Margin ${marginPct}%` : ""}` : "Stock × selling price",
          },
        ]}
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

      <Panel
        title={`Member reviews (${reviews.length})`}
        action={
          <span className="text-[11px] text-os-muted">
            {stats.lastSoldAt ? `Last sold ${formatDateTimeIST(stats.lastSoldAt)}` : "Not sold yet"}
          </span>
        }
      >
        <ProductReviewsAdmin items={reviews} />
      </Panel>

      <Panel
        title="Recent stock history"
        action={<Link href="/owner/store/inventory" className="text-[11px] font-semibold text-os-accent hover:underline">Full ledger →</Link>}
      >
        {movements.length === 0 ? (
          <p className="px-4 py-6 text-center text-[12px] text-os-muted">No stock movements for this product yet.</p>
        ) : (
          <Table head={["When", "Type", "In", "Out", "Balance", "Ref / note"]}>
            {movements.map((m) => (
              <tr key={m.id} className="border-b border-os-line/60">
                <td className="px-4 py-2.5 text-[11px] whitespace-nowrap text-os-muted tabular-nums">{formatDateTimeIST(m.createdAt)}</td>
                <td className="px-4 py-2.5 text-[11px] uppercase text-os-secondary">{m.type}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-success">{m.qtyIn > 0 ? m.qtyIn : "—"}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-danger">{m.qtyOut > 0 ? m.qtyOut : "—"}</td>
                <td className="px-4 py-2.5 font-semibold tabular-nums text-os-text">{m.balanceAfter}</td>
                <td className="px-4 py-2.5 text-[11px] text-os-muted">
                  {[m.referenceType, m.reason, m.note].filter(Boolean).join(" · ") || "—"}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
