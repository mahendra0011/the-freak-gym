import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getStoreSettings } from "@/lib/os/store/core";
import { getProduct, listProducts } from "@/lib/os/store/products";
import { listPurchaseOrders, listSuppliers } from "@/lib/os/store/purchases";
import { Empty, ModuleHeader, Panel } from "@/components/os/owner/OwnerModule";
import PurchaseForm, {
  type InitialPo,
  type PurchaseProductOption,
  type PurchaseSupplierOption,
} from "@/components/os/store/PurchaseForm";

export const metadata: Metadata = { title: "New Purchase" };

export default async function NewPurchasePage({
  searchParams,
}: {
  searchParams: Promise<{ poId?: string; productId?: string }>;
}) {
  const user = await requirePermission("store.purchase");
  const sp = await searchParams;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        <ModuleHeader title="New Purchase" desc="Supplier se stock kharido — batch, expiry aur landed cost ke saath." />
        <Panel><Empty title="Available nahi hai" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const gymId = user.gymId;
  const [suppliers, productsList, settings, pos] = await Promise.all([
    listSuppliers(gymId),
    listProducts(gymId, { status: "all" }),
    getStoreSettings(gymId),
    sp.poId ? listPurchaseOrders(gymId, 100) : Promise.resolve([]),
  ]);

  const supplierOpts: PurchaseSupplierOption[] = suppliers
    .filter((s) => s.isActive)
    .map((s) => ({ id: s.id, name: s.name, gstin: s.gstin, stateCode: s.stateCode, paymentTermsDays: s.paymentTermsDays, due: s.due }));

  const productOpts: PurchaseProductOption[] = [];
  for (const p of productsList) {
    let variants: PurchaseProductOption["variants"] = [];
    if (p.hasVariants) {
      const detail = await getProduct(gymId, p.id);
      variants = (detail?.variants ?? [])
        .filter((v) => v.isActive)
        .map((v) => ({ id: v.id, name: v.name, mrp: v.mrp, price: v.price, costPrice: v.costPrice }));
    }
    productOpts.push({
      id: p.id,
      name: p.name,
      sku: p.sku,
      unit: p.unit,
      gstPercent: p.gstPercent,
      mrp: p.mrp,
      sellingPrice: p.sellingPrice || p.mrp,
      costPrice: p.avgCost || p.costPrice,
      hasVariants: p.hasVariants,
      variants,
    });
  }

  let initialPo: InitialPo | null = null;
  if (sp.poId) {
    const po = pos.find((x) => x.id === sp.poId && (x.status === "sent" || x.status === "draft"));
    if (po) {
      initialPo = {
        id: po.id,
        poNo: po.poNo,
        supplierId: po.supplierId,
        notes: po.notes,
        items: po.items.map((i) => ({ productId: i.productId, variantId: null, qty: Math.max(0, i.qty - i.receivedQty), rate: i.rate, gstPercent: i.gstPercent })),
      };
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ModuleHeader
        title="New Purchase"
        desc="Supplier bill entry karo — stock batch-wise add hoga, weighted average cost update hoga aur supplier payable track hoga."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/suppliers" className="os-btn os-btn-secondary os-btn-sm">Suppliers</Link>
            <Link href="/owner/store/purchases" className="os-btn os-btn-secondary os-btn-sm">All purchases</Link>
          </div>
        }
      />
      {supplierOpts.length === 0 ? (
        <Panel>
          <Empty
            title="Pehle supplier add karo"
            hint="Purchase ke liye kam se kam ek supplier chahiye. Suppliers page par jaake supplier add karo."
          />
          <div className="flex justify-center pb-6">
            <Link href="/owner/store/suppliers" className="os-btn os-btn-primary os-btn-sm">Go to suppliers</Link>
          </div>
        </Panel>
      ) : (
        <PurchaseForm
          suppliers={supplierOpts}
          products={productOpts}
          taxEnabled={settings.taxEnabled}
          stateCode={settings.stateCode}
          initialPo={initialPo}
          initialProductId={sp.productId ?? null}
        />
      )}
    </div>
  );
}
