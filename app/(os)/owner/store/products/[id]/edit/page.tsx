import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getStoreSettings } from "@/lib/os/store/core";
import { listBrands, listCategories } from "@/lib/os/store/catalog";
import { getProduct } from "@/lib/os/store/products";
import { listMovements } from "@/lib/os/store/inventory";
import { formatDateTimeIST } from "@/lib/os/format";
import { ModuleHeader, Panel, Table } from "@/components/os/owner/OwnerModule";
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
  const movements = await listMovements(user.gymId, { productId: id, limit: 15 });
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

      <Panel
        title="Recent stock history"
        action={<Link href="/owner/store/inventory" className="text-[11px] font-semibold text-os-accent hover:underline">Full ledger →</Link>}
      >
        {movements.length === 0 ? (
          <p className="px-4 py-6 text-center text-[12px] text-os-muted">Is product ka koi stock movement nahi.</p>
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
