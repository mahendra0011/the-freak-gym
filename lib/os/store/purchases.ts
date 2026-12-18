import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { withTenant } from "@/lib/db/client";
import {
  productVariants,
  products,
  purchaseItems,
  purchaseOrderItems,
  purchaseOrders,
  purchaseReturnItems,
  purchaseReturns,
  purchases,
  stockBatches,
  supplierPaymentAllocations,
  supplierPayments,
  suppliers,
} from "@/lib/db/schema";
import { todayIST } from "@/lib/os/membership";
import {
  audit,
  getStoreSettings,
  likePattern,
  money,
  nextDocNo,
  qty3,
  round2,
  StoreError,
  toNum,
} from "./core";
import { applyStockChange, type ActorCtx } from "./inventory";

type PayMode = "cash" | "upi" | "card" | "netbanking" | "cheque" | "online";

/* ------------------------------- suppliers ------------------------------- */

export type SupplierListRow = {
  id: string;
  name: string;
  company: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  stateCode: string | null;
  address: string | null;
  paymentTermsDays: number;
  openingBalance: number;
  notes: string | null;
  isActive: boolean;
  purchasesCount: number;
  purchasesTotal: number;
  due: number;
  advance: number;
  outstanding: number;
  lastPurchase: string | null;
};

export async function listSuppliers(
  gymId: string,
  opts: { q?: string; hasDue?: boolean } = {}
): Promise<SupplierListRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(suppliers.gymId, gymId), isNull(suppliers.deletedAt)];
    if (opts.q?.trim()) {
      const p = likePattern(opts.q.trim());
      conds.push(
        or(
          sql`${suppliers.name} ilike ${p} escape '\\'`,
          sql`coalesce(${suppliers.company}, '') ilike ${p} escape '\\'`,
          sql`coalesce(${suppliers.phone}, '') ilike ${p} escape '\\'`
        )!
      );
    }
    const rows = await tx
      .select({
        s: suppliers,
        purchasesCount: sql<string>`(select count(*) from ${purchases} where ${purchases.supplierId} = ${suppliers.id} and ${purchases.deletedAt} is null and ${purchases.status} <> 'cancelled')`,
        purchasesTotal: sql<string>`coalesce((select sum(${purchases.total}) from ${purchases} where ${purchases.supplierId} = ${suppliers.id} and ${purchases.deletedAt} is null and ${purchases.status} <> 'cancelled'), 0)`,
        due: sql<string>`coalesce((select sum(${purchases.due}) from ${purchases} where ${purchases.supplierId} = ${suppliers.id} and ${purchases.deletedAt} is null and ${purchases.status} <> 'cancelled'), 0)`,
        advance: sql<string>`coalesce((select sum(${supplierPayments.unallocatedAmount}) from ${supplierPayments} where ${supplierPayments.supplierId} = ${suppliers.id} and ${supplierPayments.deletedAt} is null), 0)`,
        lastPurchase: sql<string | null>`(select max(${purchases.purchaseDate})::text from ${purchases} where ${purchases.supplierId} = ${suppliers.id} and ${purchases.deletedAt} is null)`,
      })
      .from(suppliers)
      .where(and(...conds))
      .orderBy(asc(suppliers.name));
    const out = rows.map((r) => {
      const due = toNum(r.due);
      const advance = toNum(r.advance);
      return {
        id: r.s.id,
        name: r.s.name,
        company: r.s.company,
        phone: r.s.phone,
        email: r.s.email,
        gstin: r.s.gstin,
        stateCode: r.s.stateCode,
        address: r.s.address,
        paymentTermsDays: r.s.paymentTermsDays,
        openingBalance: toNum(r.s.openingBalance),
        notes: r.s.notes,
        isActive: r.s.isActive,
        purchasesCount: Number(r.purchasesCount ?? 0),
        purchasesTotal: toNum(r.purchasesTotal),
        due,
        advance,
        outstanding: round2(due - advance + Math.max(0, toNum(r.s.openingBalance))),
        lastPurchase: r.lastPurchase,
      };
    });
    return opts.hasDue ? out.filter((s) => s.outstanding > 0.005) : out;
  });
}

export type SupplierInput = {
  name: string;
  company?: string | null;
  phone?: string | null;
  email?: string | null;
  gstin?: string | null;
  stateCode?: string | null;
  address?: string | null;
  paymentTermsDays?: number;
  openingBalance?: number;
  notes?: string | null;
  isActive?: boolean;
};

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

function cleanSupplier(input: Partial<SupplierInput>) {
  const out: Record<string, unknown> = {};
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (name.length < 2) throw new StoreError("INVALID_NAME", "Supplier name required", 422);
    out.name = name;
  }
  if (input.company !== undefined) out.company = input.company?.trim() || null;
  if (input.phone !== undefined) out.phone = input.phone?.trim() || null;
  if (input.email !== undefined) out.email = input.email?.trim() || null;
  if (input.gstin !== undefined) {
    const g = input.gstin?.trim().toUpperCase() || null;
    if (g && !GSTIN_RE.test(g)) throw new StoreError("INVALID_GSTIN", "GSTIN format is incorrect (e.g. 27ABCDE1234F1Z5)", 422);
    out.gstin = g;
  }
  if (input.stateCode !== undefined) out.stateCode = input.stateCode?.trim() || null;
  if (input.address !== undefined) out.address = input.address?.trim() || null;
  if (input.paymentTermsDays !== undefined) out.paymentTermsDays = Math.max(0, Math.round(input.paymentTermsDays));
  if (input.openingBalance !== undefined) out.openingBalance = money(input.openingBalance);
  if (input.notes !== undefined) out.notes = input.notes?.trim() || null;
  if (input.isActive !== undefined) out.isActive = input.isActive;
  return out;
}

export async function createSupplier(gymId: string, actorId: string, input: SupplierInput): Promise<{ id: string }> {
  if (!input.name || input.name.trim().length < 2) throw new StoreError("INVALID_NAME", "Supplier name required", 422);
  return withTenant(gymId, async (tx) => {
    const vals = cleanSupplier(input);
    const [row] = await tx
      .insert(suppliers)
      .values({ gymId, createdBy: actorId, ...(vals as Omit<typeof suppliers.$inferInsert, "gymId">), name: input.name.trim() })
      .returning({ id: suppliers.id });
    await audit(tx, gymId, actorId, "store.supplier.create", "suppliers", row.id, null, { name: input.name });
    return { id: row.id };
  });
}

export async function updateSupplier(gymId: string, actorId: string, id: string, input: Partial<SupplierInput>): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.id, id), eq(suppliers.gymId, gymId), isNull(suppliers.deletedAt)))
      .limit(1);
    if (!existing) throw new StoreError("NOT_FOUND", "Supplier not found", 404);
    const patch = { ...cleanSupplier(input), updatedAt: new Date() };
    await tx.update(suppliers).set(patch).where(eq(suppliers.id, id));
    await audit(tx, gymId, actorId, "store.supplier.update", "suppliers", id, existing, patch);
  });
}

export async function deleteSupplier(gymId: string, actorId: string, id: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [s] = await tx
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(and(eq(suppliers.id, id), eq(suppliers.gymId, gymId), isNull(suppliers.deletedAt)))
      .limit(1);
    if (!s) throw new StoreError("NOT_FOUND", "Supplier not found", 404);
    const [agg] = await tx
      .select({ due: sql<string>`coalesce(sum(${purchases.due}), 0)` })
      .from(purchases)
      .where(and(eq(purchases.gymId, gymId), eq(purchases.supplierId, id), isNull(purchases.deletedAt), sql`${purchases.status}::text <> 'cancelled'`));
    if (toNum(agg?.due) > 0.01) throw new StoreError("HAS_DUE", "first supplier ka payable clear do", 409);
    await tx
      .update(suppliers)
      .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
      .where(eq(suppliers.id, id));
    await audit(tx, gymId, actorId, "store.supplier.delete", "suppliers", id);
  });
}

/* --------------------------- supplier payments --------------------------- */

export type SupplierPaymentRow = {
  id: string;
  paymentNo: string;
  supplierId: string;
  supplierName: string;
  amount: number;
  unallocatedAmount: number;
  mode: string;
  paidOn: string;
  reference: string | null;
  note: string | null;
  createdAt: string;
};

export async function listSupplierPayments(gymId: string, opts: { supplierId?: string; limit?: number } = {}): Promise<SupplierPaymentRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(supplierPayments.gymId, gymId), isNull(supplierPayments.deletedAt)];
    if (opts.supplierId) conds.push(eq(supplierPayments.supplierId, opts.supplierId));
    const rows = await tx
      .select({ p: supplierPayments, supplierName: suppliers.name })
      .from(supplierPayments)
      .innerJoin(suppliers, eq(suppliers.id, supplierPayments.supplierId))
      .where(and(...conds))
      .orderBy(desc(supplierPayments.createdAt))
      .limit(opts.limit ?? 100);
    return rows.map((r) => ({
      id: r.p.id,
      paymentNo: r.p.paymentNo,
      supplierId: r.p.supplierId,
      supplierName: r.supplierName,
      amount: toNum(r.p.amount),
      unallocatedAmount: toNum(r.p.unallocatedAmount),
      mode: String(r.p.mode),
      paidOn: r.p.paidOn,
      reference: r.p.reference,
      note: r.p.note,
      createdAt: r.p.createdAt.toISOString(),
    }));
  });
}

export async function createSupplierPayment(
  gymId: string,
  actorId: string,
  input: {
    supplierId: string;
    amount: number;
    mode: PayMode;
    paidOn?: string;
    reference?: string | null;
    note?: string | null;
    allocations?: { purchaseId: string; amount: number }[];
  }
): Promise<{ id: string; paymentNo: string; unallocated: number }> {
  const amount = round2(input.amount);
  if (!(amount > 0)) throw new StoreError("INVALID_AMOUNT", "Payment amount must be greater than 0", 422);
  return withTenant(gymId, async (tx) => {
    const [sup] = await tx
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.id, input.supplierId), eq(suppliers.gymId, gymId), isNull(suppliers.deletedAt)))
      .limit(1);
    if (!sup) throw new StoreError("SUPPLIER_NOT_FOUND", "Supplier not found", 404);
    const settings = await getStoreSettings(gymId, tx);
    const paymentNo = await nextDocNo(tx, gymId, "supplier_payment", settings.prefixSupplierPayment);
    const [pay] = await tx
      .insert(supplierPayments)
      .values({
        gymId,
        paymentNo,
        supplierId: sup.id,
        amount: money(amount),
        unallocatedAmount: money(amount),
        mode: input.mode,
        paidOn: input.paidOn || todayIST(),
        reference: input.reference?.trim() || null,
        note: input.note?.trim() || null,
        createdBy: actorId,
      })
      .returning({ id: supplierPayments.id });
    let remaining = amount;
    for (const a of input.allocations ?? []) {
      if (remaining <= 0.005) break;
      const amt = round2(Math.min(a.amount, remaining));
      if (!(amt > 0)) continue;
      await allocateToPurchase(tx, gymId, pay.id, sup.id, a.purchaseId, amt);
      remaining = round2(remaining - amt);
    }
    await tx.update(supplierPayments).set({ unallocatedAmount: money(remaining) }).where(eq(supplierPayments.id, pay.id));
    await audit(tx, gymId, actorId, "store.supplier_payment.create", "supplier_payments", pay.id, null, {
      paymentNo,
      amount,
      supplierId: sup.id,
      unallocated: remaining,
    });
    return { id: pay.id, paymentNo, unallocated: remaining };
  });
}

async function allocateToPurchase(tx: Db, gymId: string, paymentId: string, supplierId: string, purchaseId: string, amount: number) {
  const [p] = await tx
    .select()
    .from(purchases)
    .where(and(eq(purchases.id, purchaseId), eq(purchases.gymId, gymId)))
    .limit(1)
    .for("update");
  if (!p) throw new StoreError("PURCHASE_NOT_FOUND", "Purchase not found", 404);
  if (p.supplierId !== supplierId) throw new StoreError("SUPPLIER_MISMATCH", "Purchase does not belong to this supplier", 422);
  const due = toNum(p.due);
  if (amount > due + 0.01) throw new StoreError("ALLOCATION_EXCEEDS_DUE", `Purchase ${p.purchaseNo} ka due only ₹${due} is`, 422);
  if (amount <= 0) throw new StoreError("INVALID_AMOUNT", "Allocation amount positive hona is required", 422);
  await tx.insert(supplierPaymentAllocations).values({ gymId, paymentId, purchaseId, amount: money(amount) });
  const newDue = round2(Math.max(0, due - amount));
  await tx
    .update(purchases)
    .set({ paid: money(toNum(p.paid) + amount), due: newDue < 0.005 ? "0" : money(newDue), updatedAt: new Date() })
    .where(eq(purchases.id, purchaseId));
}

/** Allocate an existing advance payment's unallocated balance to purchases. */
export async function allocateSupplierPayment(
  gymId: string,
  actorId: string,
  paymentId: string,
  allocations: { purchaseId: string; amount: number }[]
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [pay] = await tx
      .select()
      .from(supplierPayments)
      .where(and(eq(supplierPayments.id, paymentId), eq(supplierPayments.gymId, gymId), isNull(supplierPayments.deletedAt)))
      .limit(1)
      .for("update");
    if (!pay) throw new StoreError("NOT_FOUND", "Payment not found", 404);
    let remaining = toNum(pay.unallocatedAmount);
    for (const a of allocations) {
      const amt = round2(Math.min(a.amount, remaining));
      if (!(amt > 0)) continue;
      await allocateToPurchase(tx, gymId, pay.id, pay.supplierId, a.purchaseId, amt);
      remaining = round2(remaining - amt);
    }
    await tx.update(supplierPayments).set({ unallocatedAmount: money(remaining) }).where(eq(supplierPayments.id, paymentId));
    await audit(tx, gymId, actorId, "store.supplier_payment.allocate", "supplier_payments", paymentId, null, { allocations });
  });
}

/* ------------------------------- purchases ------------------------------- */

export type PurchaseInput = {
  supplierId: string;
  supplierInvoiceNo?: string | null;
  supplierInvoiceDate?: string | null;
  purchaseDate?: string;
  purchaseOrderId?: string | null;
  items: {
    productId: string;
    variantId?: string | null;
    qty: number;
    freeQty?: number;
    rate: number;
    gstPercent?: number;
    discountAmount?: number;
    mrp?: number | null;
    sellingPrice?: number | null;
    batchNo?: string | null;
    expiryDate?: string | null;
  }[];
  discount?: number;
  otherCharges?: number;
  payments?: { mode: PayMode; amount: number; reference?: string | null }[];
  notes?: string | null;
  attachmentUrl?: string | null;
};

export async function createPurchase(
  gymId: string,
  actorId: string,
  input: PurchaseInput
): Promise<{ id: string; purchaseNo: string; total: number; paid: number; due: number }> {
  if (!input.items?.length) throw new StoreError("EMPTY", "Purchase in kam se kam ek item is required", 422);
  return withTenant(gymId, async (tx) => {
    const [sup] = await tx
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.id, input.supplierId), eq(suppliers.gymId, gymId), isNull(suppliers.deletedAt)))
      .limit(1);
    if (!sup) throw new StoreError("SUPPLIER_NOT_FOUND", "Supplier not found", 404);
    const settings = await getStoreSettings(gymId, tx);
    const purchaseDate = input.purchaseDate || todayIST();
    const purchaseNo = await nextDocNo(tx, gymId, "purchase", settings.prefixPurchase);
    const interState = Boolean(sup.stateCode && settings.stateCode && sup.stateCode !== settings.stateCode);

    const productIds = [...new Set(input.items.map((i) => i.productId))];
    const prodRows = await tx
      .select()
      .from(products)
      .where(and(eq(products.gymId, gymId), inArray(products.id, productIds)))
      .orderBy(asc(products.id))
      .for("update");
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const variantIds = input.items.map((i) => i.variantId).filter(Boolean) as string[];
    const varRows = variantIds.length
      ? await tx.select().from(productVariants).where(and(eq(productVariants.gymId, gymId), inArray(productVariants.id, variantIds)))
      : [];
    const varMap = new Map(varRows.map((v) => [v.id, v]));

    type Line = {
      productId: string;
      variantId: string | null;
      qty: number;
      freeQty: number;
      rate: number;
      discountAmount: number;
      gstPercent: number;
      taxable: number;
      cgst: number;
      sgst: number;
      igst: number;
      lineTotal: number;
      mrp: number | null;
      sellingPrice: number | null;
      batchNo: string | null;
      expiryDate: string | null;
      landed: number;
    };
    const lines: Line[] = [];
    for (const it of input.items) {
      const p = prodMap.get(it.productId);
      if (!p) throw new StoreError("PRODUCT_NOT_FOUND", "Product not found", 404, { productId: it.productId });
      const variant = it.variantId ? varMap.get(it.variantId) : null;
      if (it.variantId && (!variant || variant.productId !== p.id)) throw new StoreError("VARIANT_NOT_FOUND", "Variant not found", 404);
      const qty = toNum(it.qty);
      if (!(qty > 0)) throw new StoreError("INVALID_QTY", "Purchase qty must be greater than 0", 422);
      const freeQty = Math.max(0, toNum(it.freeQty));
      const rate = toNum(it.rate);
      if (rate < 0) throw new StoreError("INVALID_RATE", "Rate negative cannot be done", 422);
      const disc = Math.max(0, toNum(it.discountAmount));
      const gross = round2(qty * rate - disc);
      const gstPercent = settings.taxEnabled ? toNum(it.gstPercent ?? p.gstPercent) : 0;
      const gstAmt = round2(gross * (gstPercent / 100));
      lines.push({
        productId: p.id,
        variantId: variant?.id ?? null,
        qty,
        freeQty,
        rate,
        discountAmount: disc,
        gstPercent,
        taxable: gross,
        cgst: interState ? 0 : round2(gstAmt / 2),
        sgst: interState ? 0 : round2(gstAmt - gstAmt / 2),
        igst: interState ? gstAmt : 0,
        lineTotal: round2(gross + gstAmt),
        mrp: it.mrp != null ? toNum(it.mrp) : variant ? toNum(variant.mrp) : toNum(p.mrp),
        sellingPrice: it.sellingPrice != null ? toNum(it.sellingPrice) : null,
        batchNo: it.batchNo?.trim() || null,
        expiryDate: it.expiryDate || null,
        landed: 0,
      });
    }
    const subtotal = round2(lines.reduce((s, l) => s + l.taxable, 0));
    const headerDiscount = round2(Math.max(0, Math.min(toNum(input.discount), subtotal)));
    const taxableValue = round2(subtotal - headerDiscount);
    const cgst = round2(lines.reduce((s, l) => s + l.cgst, 0));
    const sgst = round2(lines.reduce((s, l) => s + l.sgst, 0));
    const igst = round2(lines.reduce((s, l) => s + l.igst, 0));
    const taxTotal = round2(cgst + sgst + igst);
    const otherCharges = round2(Math.max(0, toNum(input.otherCharges)));
    const rawTotal = round2(taxableValue + taxTotal + otherCharges);
    const total = settings.roundOff ? Math.round(rawTotal) : rawTotal;
    const roundOff = round2(total - rawTotal);

    // landed cost incl. allocated header discount + other charges by taxable value
    const allocBase = subtotal > 0 ? subtotal : 1;
    for (const l of lines) {
      const share = l.taxable / allocBase;
      const allocCharges = otherCharges * share;
      const allocDiscount = headerDiscount * share;
      const units = l.qty + l.freeQty;
      l.landed = round2(Math.max(0, l.taxable - allocDiscount + allocCharges) / units);
    }

    const [purchase] = await tx
      .insert(purchases)
      .values({
        gymId,
        purchaseNo,
        supplierId: sup.id,
        supplierInvoiceNo: input.supplierInvoiceNo?.trim() || null,
        supplierInvoiceDate: input.supplierInvoiceDate || null,
        purchaseDate,
        purchaseOrderId: input.purchaseOrderId || null,
        subtotal: money(subtotal),
        discount: money(headerDiscount),
        taxableValue: money(taxableValue),
        cgst: money(cgst),
        sgst: money(sgst),
        igst: money(igst),
        taxTotal: money(taxTotal),
        otherCharges: money(otherCharges),
        roundOff: money(roundOff),
        total: money(total),
        paid: "0",
        due: money(total),
        status: "received",
        attachmentUrl: input.attachmentUrl || null,
        notes: input.notes?.trim() || null,
        createdBy: actorId,
      })
      .returning({ id: purchases.id });

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const p = prodMap.get(l.productId)!;
      const [pi] = await tx
        .insert(purchaseItems)
        .values({
          gymId,
          purchaseId: purchase.id,
          productId: l.productId,
          variantId: l.variantId,
          qty: qty3(l.qty),
          freeQty: qty3(l.freeQty),
          rate: money(l.rate),
          discountAmount: money(l.discountAmount),
          gstPercent: money(l.gstPercent),
          taxableValue: money(l.taxable),
          cgst: money(l.cgst),
          sgst: money(l.sgst),
          igst: money(l.igst),
          lineTotal: money(l.lineTotal),
          mrp: l.mrp != null ? money(l.mrp) : null,
          sellingPrice: l.sellingPrice != null ? money(l.sellingPrice) : null,
          batchNo: l.batchNo,
          expiryDate: l.expiryDate,
          sortOrder: i,
        })
        .returning({ id: purchaseItems.id });

      // create lot (qty 0) then stock-in through applyStockChange so stock/ledger stay in sync
      const [batch] = await tx
        .insert(stockBatches)
        .values({
          gymId,
          productId: l.productId,
          variantId: l.variantId,
          batchNo: l.batchNo,
          expiryDate: l.expiryDate,
          qtyIn: "0",
          qtyAvailable: "0",
          costPrice: money(l.landed),
          mrp: l.mrp != null ? money(l.mrp) : null,
          purchaseItemId: pi.id,
        })
        .returning({ id: stockBatches.id });

      const totalUnits = round2(l.qty + l.freeQty);
      await applyStockChange(tx, gymId, actorId, {
        productId: l.productId,
        variantId: l.variantId,
        batchId: batch.id,
        qtyChange: totalUnits,
        type: "purchase",
        referenceType: "purchase",
        referenceId: purchase.id,
        note: purchaseNo,
        unitCost: l.landed,
      });

      // costing: last landed + weighted average
      if (l.variantId) {
        const v = varMap.get(l.variantId)!;
        const oldStock = toNum(v.stock);
        const oldAvg = toNum(v.avgCost) || toNum(v.costPrice);
        const newAvg = oldStock + totalUnits > 0 ? (oldStock * oldAvg + totalUnits * l.landed) / (oldStock + totalUnits) : l.landed;
        const patchV: Partial<typeof productVariants.$inferInsert> = { avgCost: round2(newAvg).toFixed(4), updatedAt: new Date() };
        if (l.mrp != null) patchV.mrp = money(l.mrp);
        if (l.sellingPrice != null) patchV.price = money(l.sellingPrice);
        if (settings.costMethod === "last") patchV.costPrice = money(l.landed);
        await tx.update(productVariants).set(patchV).where(eq(productVariants.id, l.variantId));
      }
      const fresh = (await tx.select().from(products).where(eq(products.id, l.productId)).limit(1))[0] ?? p;
      // applyStockChange after fresh.stock me totalUnits already jud chuka is -
      // weighted average is required for the stock received first.
      const oldStock = Math.max(0, toNum(fresh.stock) - totalUnits);
      const oldAvg = toNum(fresh.avgCost) || toNum(fresh.costPrice);
      const newAvg = oldStock + totalUnits > 0 ? (oldStock * oldAvg + totalUnits * l.landed) / (oldStock + totalUnits) : l.landed;
      const patchP: Partial<typeof products.$inferInsert> = { avgCost: round2(newAvg).toFixed(4), updatedAt: new Date() };
      if (settings.costMethod === "last") patchP.costPrice = money(l.landed);
      if (l.mrp != null) patchP.mrp = money(l.mrp);
      if (l.sellingPrice != null) patchP.sellingPrice = money(l.sellingPrice);
      await tx.update(products).set(patchP).where(eq(products.id, l.productId));

      if (input.purchaseOrderId) {
        await tx
          .update(purchaseOrderItems)
          .set({ receivedQty: sql`least(${purchaseOrderItems.qty}, ${purchaseOrderItems.receivedQty} + ${qty3(totalUnits)}::numeric)` })
          .where(
            and(
              eq(purchaseOrderItems.purchaseOrderId, input.purchaseOrderId),
              eq(purchaseOrderItems.productId, l.productId),
              l.variantId ? eq(purchaseOrderItems.variantId, l.variantId) : sql`true`,
              eq(purchaseOrderItems.gymId, gymId)
            )
          );
      }
    }

    // PO status
    if (input.purchaseOrderId) {
      const poItems = await tx
        .select()
        .from(purchaseOrderItems)
        .where(and(eq(purchaseOrderItems.purchaseOrderId, input.purchaseOrderId), eq(purchaseOrderItems.gymId, gymId)));
      const fully = poItems.length > 0 && poItems.every((x) => toNum(x.receivedQty) >= toNum(x.qty));
      await tx
        .update(purchaseOrders)
        .set({ status: fully ? "received" : "partially_received", updatedAt: new Date() })
        .where(and(eq(purchaseOrders.id, input.purchaseOrderId), eq(purchaseOrders.gymId, gymId)));
    }

    // payments → supplier_payments + allocation to this purchase
    const payRows = (input.payments ?? []).filter((p) => toNum(p.amount) > 0);
    const paidTotal = round2(payRows.reduce((s, p) => s + toNum(p.amount), 0));
    let paid = 0;
    if (paidTotal > 0) {
      const payNo = await nextDocNo(tx, gymId, "supplier_payment", settings.prefixSupplierPayment);
      paid = round2(Math.min(paidTotal, total));
      const unallocated = round2(Math.max(0, paidTotal - total));
      const [pay] = await tx
        .insert(supplierPayments)
        .values({
          gymId,
          paymentNo: payNo,
          supplierId: sup.id,
          amount: money(paidTotal),
          unallocatedAmount: money(unallocated),
          mode: payRows[0].mode,
          paidOn: purchaseDate,
          reference: payRows.map((p) => p.reference).filter(Boolean).join(", ") || null,
          note: `Against ${purchaseNo}`,
          createdBy: actorId,
        })
        .returning({ id: supplierPayments.id });
      if (paid > 0) {
        await tx.insert(supplierPaymentAllocations).values({
          gymId,
          paymentId: pay.id,
          purchaseId: purchase.id,
          amount: money(paid),
        });
      }
    }
    const due = round2(total - paid);
    await tx
      .update(purchases)
      .set({ paid: money(paid), due: due < 0.005 ? "0" : money(due) })
      .where(eq(purchases.id, purchase.id));

    await audit(tx, gymId, actorId, "store.purchase.create", "purchases", purchase.id, null, {
      purchaseNo,
      supplierId: sup.id,
      total,
      paid,
      due,
      items: lines.length,
    });
    return { id: purchase.id, purchaseNo, total, paid, due: due < 0.005 ? 0 : due };
  });
}

export type PurchaseListRow = {
  id: string;
  purchaseNo: string;
  supplierId: string;
  supplierName: string;
  supplierInvoiceNo: string | null;
  purchaseDate: string;
  total: number;
  paid: number;
  due: number;
  status: string;
  itemCount: number;
  createdAt: string;
};

export async function listPurchases(
  gymId: string,
  opts: { from?: string; to?: string; supplierId?: string; status?: string; limit?: number } = {}
): Promise<PurchaseListRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(purchases.gymId, gymId), isNull(purchases.deletedAt)];
    if (opts.from) conds.push(sql`${purchases.purchaseDate} >= ${opts.from}`);
    if (opts.to) conds.push(sql`${purchases.purchaseDate} <= ${opts.to}`);
    if (opts.supplierId) conds.push(eq(purchases.supplierId, opts.supplierId));
    if (opts.status) conds.push(sql`${purchases.status}::text = ${opts.status}`);
    const rows = await tx
      .select({
        p: purchases,
        supplierName: suppliers.name,
        itemCount: sql<string>`(select count(*) from ${purchaseItems} where ${purchaseItems.purchaseId} = ${purchases.id})`,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(suppliers.id, purchases.supplierId))
      .where(and(...conds))
      .orderBy(desc(purchases.purchaseDate), desc(purchases.createdAt))
      .limit(opts.limit ?? 150);
    return rows.map((r) => ({
      id: r.p.id,
      purchaseNo: r.p.purchaseNo,
      supplierId: r.p.supplierId,
      supplierName: r.supplierName,
      supplierInvoiceNo: r.p.supplierInvoiceNo,
      purchaseDate: r.p.purchaseDate,
      total: toNum(r.p.total),
      paid: toNum(r.p.paid),
      due: toNum(r.p.due),
      status: r.p.status,
      itemCount: Number(r.itemCount ?? 0),
      createdAt: r.p.createdAt.toISOString(),
    }));
  });
}

export type PurchaseDetail = {
  id: string;
  purchaseNo: string;
  supplierId: string;
  supplierName: string;
  supplierInvoiceNo: string | null;
  supplierInvoiceDate: string | null;
  purchaseDate: string;
  subtotal: number;
  discount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  taxTotal: number;
  otherCharges: number;
  roundOff: number;
  total: number;
  paid: number;
  due: number;
  status: string;
  notes: string | null;
  attachmentUrl: string | null;
  cancelReason: string | null;
  createdAt: string;
  items: {
    id: string;
    productId: string;
    productName: string;
    variantId: string | null;
    qty: number;
    freeQty: number;
    rate: number;
    gstPercent: number;
    taxableValue: number;
    lineTotal: number;
    mrp: number | null;
    sellingPrice: number | null;
    batchNo: string | null;
    expiryDate: string | null;
    returnedQty: number;
    batches: { id: string; batchNo: string | null; expiryDate: string | null; qtyIn: number; qtyAvailable: number; costPrice: number }[];
  }[];
  payments: { id: string; paymentNo: string; amount: number; mode: string; paidOn: string }[];
};

export async function getPurchase(gymId: string, id: string): Promise<PurchaseDetail | null> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ p: purchases, supplierName: suppliers.name })
      .from(purchases)
      .innerJoin(suppliers, eq(suppliers.id, purchases.supplierId))
      .where(and(eq(purchases.id, id), eq(purchases.gymId, gymId)))
      .limit(1);
    if (!row) return null;
    const items = await tx
      .select({
        pi: purchaseItems,
        productName: products.name,
      })
      .from(purchaseItems)
      .innerJoin(products, eq(products.id, purchaseItems.productId))
      .where(and(eq(purchaseItems.purchaseId, id), eq(purchaseItems.gymId, gymId)))
      .orderBy(asc(purchaseItems.sortOrder));
    const itemIds = items.map((i) => i.pi.id);
    const batches = itemIds.length
      ? await tx.select().from(stockBatches).where(and(eq(stockBatches.gymId, gymId), inArray(stockBatches.purchaseItemId, itemIds)))
      : [];
    const returned = itemIds.length
      ? await tx
          .select({ purchaseItemId: purchaseReturnItems.purchaseItemId, qty: sql<string>`sum(${purchaseReturnItems.qty})` })
          .from(purchaseReturnItems)
          .innerJoin(purchaseReturns, eq(purchaseReturns.id, purchaseReturnItems.purchaseReturnId))
          .where(and(eq(purchaseReturnItems.gymId, gymId), inArray(purchaseReturnItems.purchaseItemId, itemIds), eq(purchaseReturns.status, "completed")))
          .groupBy(purchaseReturnItems.purchaseItemId)
      : [];
    const retMap = new Map(returned.map((r) => [r.purchaseItemId, toNum(r.qty)]));
    const pays = await tx
      .select({
        id: supplierPayments.id,
        paymentNo: supplierPayments.paymentNo,
        amount: supplierPaymentAllocations.amount,
        mode: supplierPayments.mode,
        paidOn: supplierPayments.paidOn,
      })
      .from(supplierPaymentAllocations)
      .innerJoin(supplierPayments, eq(supplierPayments.id, supplierPaymentAllocations.paymentId))
      .where(and(eq(supplierPaymentAllocations.gymId, gymId), eq(supplierPaymentAllocations.purchaseId, id)));
    const p = row.p;
    return {
      id: p.id,
      purchaseNo: p.purchaseNo,
      supplierId: p.supplierId,
      supplierName: row.supplierName,
      supplierInvoiceNo: p.supplierInvoiceNo,
      supplierInvoiceDate: p.supplierInvoiceDate,
      purchaseDate: p.purchaseDate,
      subtotal: toNum(p.subtotal),
      discount: toNum(p.discount),
      taxableValue: toNum(p.taxableValue),
      cgst: toNum(p.cgst),
      sgst: toNum(p.sgst),
      igst: toNum(p.igst),
      taxTotal: toNum(p.taxTotal),
      otherCharges: toNum(p.otherCharges),
      roundOff: toNum(p.roundOff),
      total: toNum(p.total),
      paid: toNum(p.paid),
      due: toNum(p.due),
      status: p.status,
      notes: p.notes,
      attachmentUrl: p.attachmentUrl,
      cancelReason: p.cancelReason,
      createdAt: p.createdAt.toISOString(),
      items: items.map((x) => ({
        id: x.pi.id,
        productId: x.pi.productId,
        productName: x.productName,
        variantId: x.pi.variantId,
        qty: toNum(x.pi.qty),
        freeQty: toNum(x.pi.freeQty),
        rate: toNum(x.pi.rate),
        gstPercent: toNum(x.pi.gstPercent),
        taxableValue: toNum(x.pi.taxableValue),
        lineTotal: toNum(x.pi.lineTotal),
        mrp: x.pi.mrp == null ? null : toNum(x.pi.mrp),
        sellingPrice: x.pi.sellingPrice == null ? null : toNum(x.pi.sellingPrice),
        batchNo: x.pi.batchNo,
        expiryDate: x.pi.expiryDate,
        returnedQty: retMap.get(x.pi.id) ?? 0,
        batches: batches
          .filter((b) => b.purchaseItemId === x.pi.id)
          .map((b) => ({
            id: b.id,
            batchNo: b.batchNo,
            expiryDate: b.expiryDate,
            qtyIn: toNum(b.qtyIn),
            qtyAvailable: toNum(b.qtyAvailable),
            costPrice: toNum(b.costPrice),
          })),
      })),
      payments: pays.map((x) => ({ ...x, amount: toNum(x.amount) })),
    };
  });
}

export async function cancelPurchase(gymId: string, actorId: string, id: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new StoreError("REASON_REQUIRED", "Cancel reason required", 422);
  await withTenant(gymId, async (tx) => {
    const [p] = await tx
      .select()
      .from(purchases)
      .where(and(eq(purchases.id, id), eq(purchases.gymId, gymId), isNull(purchases.deletedAt)))
      .limit(1)
      .for("update");
    if (!p) throw new StoreError("NOT_FOUND", "Purchase not found", 404);
    if (p.status === "cancelled") throw new StoreError("ALREADY_CANCELLED", "Purchase already cancelled is", 409);
    if (toNum(p.paid) > 0.01) throw new StoreError("HAS_PAYMENTS", "Paid purchase cancel cannot be done — first payment reverse do", 409);
    const batches = await tx
      .select()
      .from(stockBatches)
      .where(
        and(
          eq(stockBatches.gymId, gymId),
          sql`${stockBatches.purchaseItemId} in (select ${purchaseItems.id} from ${purchaseItems} where ${purchaseItems.purchaseId} = ${id})`
        )
      );
    for (const b of batches) {
      if (Math.abs(toNum(b.qtyAvailable) - toNum(b.qtyIn)) > 0.0005) {
        throw new StoreError("STOCK_CONSUMED", "Is purchase ka stock already use/return has already been done — cancel cannot be done", 409);
      }
    }
    const items = await tx.select().from(purchaseItems).where(eq(purchaseItems.purchaseId, id));
    for (const b of batches) {
      const it = items.find((x) => x.id === b.purchaseItemId);
      if (!it) continue;
      await applyStockChange(tx, gymId, actorId, {
        productId: b.productId,
        variantId: b.variantId,
        batchId: b.id,
        qtyChange: -toNum(b.qtyAvailable),
        type: "purchase_return",
        referenceType: "purchase_cancel",
        referenceId: id,
        note: `Cancel: ${reason}`,
        unitCost: toNum(b.costPrice),
      });
    }
    await tx
      .update(purchases)
      .set({
        status: "cancelled",
        cancelledAt: new Date(),
        cancelledBy: actorId,
        cancelReason: reason.trim(),
        due: "0",
        updatedAt: new Date(),
      })
      .where(eq(purchases.id, id));
    await audit(tx, gymId, actorId, "store.purchase.cancel", "purchases", id, { status: p.status }, { reason });
  });
}

/* --------------------------- purchase returns --------------------------- */

export async function createPurchaseReturn(
  gymId: string,
  actor: ActorCtx,
  input: {
    purchaseId: string;
    reason?: string | null;
    settlement?: "adjust_payable" | "refund" | "credit_note";
    returnDate?: string;
    items: { purchaseItemId: string; batchId?: string | null; qty: number; rate?: number }[];
  }
): Promise<{ id: string; returnNo: string; total: number }> {
  if (!input.items?.length) throw new StoreError("EMPTY", "Return for items is required", 422);
  return withTenant(gymId, async (tx) => {
    const [p] = await tx
      .select()
      .from(purchases)
      .where(and(eq(purchases.id, input.purchaseId), eq(purchases.gymId, gymId), isNull(purchases.deletedAt)))
      .limit(1)
      .for("update");
    if (!p) throw new StoreError("NOT_FOUND", "Purchase not found", 404);
    if (p.status === "cancelled") throw new StoreError("PURCHASE_CANCELLED", "Cancelled purchase ka return cannot be done", 409);
    const settings = await getStoreSettings(gymId, tx);
    const items = await tx.select().from(purchaseItems).where(eq(purchaseItems.purchaseId, p.id));
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const returnNo = await nextDocNo(tx, gymId, "purchase_return", settings.prefixPurchaseReturn);
    const returnDate = input.returnDate || todayIST();
    const [ret] = await tx
      .insert(purchaseReturns)
      .values({
        gymId,
        returnNo,
        purchaseId: p.id,
        supplierId: p.supplierId,
        returnDate,
        reason: input.reason?.trim() || null,
        settlement: input.settlement ?? "adjust_payable",
        status: "completed",
        createdBy: actor.userId,
      })
      .returning({ id: purchaseReturns.id });

    // qty already returned - must not exceed purchased qty for the items in this request.
    const returnItemIds = [...new Set(input.items.map((r) => r.purchaseItemId))];
    const prevReturned = returnItemIds.length
      ? await tx
          .select({ purchaseItemId: purchaseReturnItems.purchaseItemId, qty: sql<string>`sum(${purchaseReturnItems.qty})` })
          .from(purchaseReturnItems)
          .innerJoin(purchaseReturns, eq(purchaseReturns.id, purchaseReturnItems.purchaseReturnId))
          .where(
            and(
              eq(purchaseReturnItems.gymId, gymId),
              inArray(purchaseReturnItems.purchaseItemId, returnItemIds),
              eq(purchaseReturns.status, "completed")
            )
          )
          .groupBy(purchaseReturnItems.purchaseItemId)
      : [];
    const prevReturnedMap = new Map(prevReturned.map((r) => [r.purchaseItemId, toNum(r.qty)]));
    const requestedSoFar = new Map<string, number>();

    let subtotal = 0;
    let tax = 0;
    for (const r of input.items) {
      const it = itemMap.get(r.purchaseItemId);
      if (!it) throw new StoreError("ITEM_NOT_FOUND", "Purchase item not found", 404);
      const qty = toNum(r.qty);
      if (!(qty > 0)) throw new StoreError("INVALID_QTY", "Return qty positive honi is required", 422);
      const alreadyReturned = (prevReturnedMap.get(it.id) ?? 0) + (requestedSoFar.get(it.id) ?? 0);
      if (qty > toNum(it.qty) - alreadyReturned + 0.0005) {
        throw new StoreError("RETURN_QTY_EXCEEDED", "Return qty cannot exceed purchased qty", 422);
      }
      requestedSoFar.set(it.id, (requestedSoFar.get(it.id) ?? 0) + qty);
      const rate = r.rate != null ? toNum(r.rate) : toNum(it.rate);
      const lineTaxable = round2(qty * rate);
      const lineTax = round2(lineTaxable * (toNum(it.gstPercent) / 100));
      subtotal += lineTaxable;
      tax += lineTax;

      let remaining = qty;
      const batches = await tx
        .select()
        .from(stockBatches)
        .where(
          and(
            eq(stockBatches.gymId, gymId),
            eq(stockBatches.purchaseItemId, it.id),
            r.batchId ? eq(stockBatches.id, r.batchId) : sql`true`,
            sql`${stockBatches.qtyAvailable} > 0`
          )
        )
        .orderBy(asc(stockBatches.createdAt))
        .for("update");
      for (const b of batches) {
        if (remaining <= 0.0005) break;
        const take = Math.min(toNum(b.qtyAvailable), remaining);
        if (take <= 0) continue;
        await applyStockChange(tx, gymId, actor.userId, {
          productId: b.productId,
          variantId: b.variantId,
          batchId: b.id,
          qtyChange: -take,
          type: "purchase_return",
          referenceType: "purchase_return",
          referenceId: ret.id,
          note: returnNo,
          unitCost: toNum(b.costPrice),
        });
        await tx.insert(purchaseReturnItems).values({
          gymId,
          purchaseReturnId: ret.id,
          purchaseItemId: it.id,
          productId: b.productId,
          variantId: b.variantId,
          batchId: b.id,
          qty: qty3(take),
          rate: money(rate),
          gstPercent: money(toNum(it.gstPercent)),
          lineTotal: money(take * rate * (1 + toNum(it.gstPercent) / 100)),
        });
        remaining -= take;
      }
      if (remaining > 0.0005) throw new StoreError("INSUFFICIENT_BATCH_STOCK", "Itna stock return for is not available", 409);
    }
    const total = round2(subtotal + tax);
    await tx
      .update(purchaseReturns)
      .set({ subtotal: money(subtotal), tax: money(tax), total: money(total) })
      .where(eq(purchaseReturns.id, ret.id));
    if ((input.settlement ?? "adjust_payable") === "adjust_payable") {
      const newDue = round2(Math.max(0, toNum(p.due) - total));
      await tx
        .update(purchases)
        .set({ due: newDue < 0.005 ? "0" : money(newDue), updatedAt: new Date() })
        .where(eq(purchases.id, p.id));
    }
    await audit(tx, gymId, actor.userId, "store.purchase.return", "purchase_returns", ret.id, null, {
      returnNo,
      purchaseId: p.id,
      total,
      settlement: input.settlement ?? "adjust_payable",
    });
    return { id: ret.id, returnNo, total };
  });
}

export async function listPurchaseReturns(gymId: string, limit = 60) {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({ r: purchaseReturns, purchaseNo: purchases.purchaseNo, supplierName: suppliers.name })
      .from(purchaseReturns)
      .innerJoin(purchases, eq(purchases.id, purchaseReturns.purchaseId))
      .innerJoin(suppliers, eq(suppliers.id, purchaseReturns.supplierId))
      .where(eq(purchaseReturns.gymId, gymId))
      .orderBy(desc(purchaseReturns.createdAt))
      .limit(limit);
    return rows.map((x) => ({
      id: x.r.id,
      returnNo: x.r.returnNo,
      purchaseId: x.r.purchaseId,
      purchaseNo: x.purchaseNo,
      supplierName: x.supplierName,
      returnDate: x.r.returnDate,
      total: toNum(x.r.total),
      settlement: x.r.settlement,
      reason: x.r.reason,
      status: x.r.status,
    }));
  });
}

/* ----------------------------- purchase orders ----------------------------- */

export type PurchaseOrderRow = {
  id: string;
  poNo: string;
  supplierId: string;
  supplierName: string;
  status: string;
  expectedDate: string | null;
  subtotal: number;
  tax: number;
  total: number;
  notes: string | null;
  createdAt: string;
  items: { id: string; productId: string; productName: string; qty: number; rate: number; gstPercent: number; receivedQty: number }[];
};

export async function listPurchaseOrders(gymId: string, limit = 80): Promise<PurchaseOrderRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({ po: purchaseOrders, supplierName: suppliers.name })
      .from(purchaseOrders)
      .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
      .where(and(eq(purchaseOrders.gymId, gymId), isNull(purchaseOrders.deletedAt)))
      .orderBy(desc(purchaseOrders.createdAt))
      .limit(limit);
    const ids = rows.map((r) => r.po.id);
    const items = ids.length
      ? await tx
          .select({ poi: purchaseOrderItems, productName: products.name })
          .from(purchaseOrderItems)
          .innerJoin(products, eq(products.id, purchaseOrderItems.productId))
          .where(and(eq(purchaseOrderItems.gymId, gymId), inArray(purchaseOrderItems.purchaseOrderId, ids)))
      : [];
    return rows.map((r) => ({
      id: r.po.id,
      poNo: r.po.poNo,
      supplierId: r.po.supplierId,
      supplierName: r.supplierName,
      status: r.po.status,
      expectedDate: r.po.expectedDate,
      subtotal: toNum(r.po.subtotal),
      tax: toNum(r.po.tax),
      total: toNum(r.po.total),
      notes: r.po.notes,
      createdAt: r.po.createdAt.toISOString(),
      items: items
        .filter((i) => i.poi.purchaseOrderId === r.po.id)
        .map((i) => ({
          id: i.poi.id,
          productId: i.poi.productId,
          productName: i.productName,
          qty: toNum(i.poi.qty),
          rate: toNum(i.poi.rate),
          gstPercent: toNum(i.poi.gstPercent),
          receivedQty: toNum(i.poi.receivedQty),
        })),
    }));
  });
}

export async function createPurchaseOrder(
  gymId: string,
  actorId: string,
  input: {
    supplierId: string;
    expectedDate?: string | null;
    notes?: string | null;
    terms?: string | null;
    items: { productId: string; variantId?: string | null; qty: number; rate: number; gstPercent?: number }[];
  }
): Promise<{ id: string; poNo: string; total: number }> {
  if (!input.items?.length) throw new StoreError("EMPTY", "PO in kam se kam ek item is required", 422);
  return withTenant(gymId, async (tx) => {
    const [sup] = await tx
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(and(eq(suppliers.id, input.supplierId), eq(suppliers.gymId, gymId), isNull(suppliers.deletedAt)))
      .limit(1);
    if (!sup) throw new StoreError("SUPPLIER_NOT_FOUND", "Supplier not found", 404);
    const settings = await getStoreSettings(gymId, tx);
    const poNo = await nextDocNo(tx, gymId, "purchase_order", settings.prefixPo);
    const prodIds = input.items.map((i) => i.productId);
    const prods = await tx.select().from(products).where(and(eq(products.gymId, gymId), inArray(products.id, prodIds)));
    const pm = new Map(prods.map((p) => [p.id, p]));
    let subtotal = 0;
    let tax = 0;
    const lines = input.items.map((i, idx) => {
      const p = pm.get(i.productId);
      if (!p) throw new StoreError("PRODUCT_NOT_FOUND", "Product not found", 404, { productId: i.productId });
      const qty = toNum(i.qty);
      if (!(qty > 0)) throw new StoreError("INVALID_QTY", "Qty positive honi is required", 422);
      const rate = Math.max(0, toNum(i.rate));
      const gst = settings.taxEnabled ? toNum(i.gstPercent ?? p.gstPercent) : 0;
      const lineTotal = round2(qty * rate * (1 + gst / 100));
      subtotal += qty * rate;
      tax += qty * rate * (gst / 100);
      return { productId: p.id, variantId: i.variantId || null, qty, rate, gst, lineTotal, sortOrder: idx };
    });
    const total = round2(subtotal + tax);
    const [po] = await tx
      .insert(purchaseOrders)
      .values({
        gymId,
        poNo,
        supplierId: sup.id,
        status: "draft",
        expectedDate: input.expectedDate || null,
        subtotal: money(subtotal),
        tax: money(tax),
        total: money(total),
        notes: input.notes?.trim() || null,
        terms: input.terms?.trim() || null,
        createdBy: actorId,
      })
      .returning({ id: purchaseOrders.id });
    await tx.insert(purchaseOrderItems).values(
      lines.map((l) => ({
        gymId,
        purchaseOrderId: po.id,
        productId: l.productId,
        variantId: l.variantId,
        qty: qty3(l.qty),
        rate: money(l.rate),
        gstPercent: money(l.gst),
        lineTotal: money(l.lineTotal),
        sortOrder: l.sortOrder,
      }))
    );
    await audit(tx, gymId, actorId, "store.purchase_order.create", "purchase_orders", po.id, null, { poNo, total });
    return { id: po.id, poNo, total };
  });
}

export async function setPurchaseOrderStatus(
  gymId: string,
  actorId: string,
  id: string,
  status: "draft" | "sent" | "cancelled"
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [po] = await tx
      .select()
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.gymId, gymId), isNull(purchaseOrders.deletedAt)))
      .limit(1);
    if (!po) throw new StoreError("NOT_FOUND", "Purchase order not found", 404);
    await tx
      .update(purchaseOrders)
      .set({ status, sentAt: status === "sent" ? new Date() : po.sentAt, updatedAt: new Date() })
      .where(eq(purchaseOrders.id, id));
    await audit(tx, gymId, actorId, "store.purchase_order.status", "purchase_orders", id, { status: po.status }, { status });
  });
}

/** Suppliers that have pending bills (for payment allocation UI). */
export async function listSupplierDues(gymId: string, supplierId?: string) {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(purchases.gymId, gymId), isNull(purchases.deletedAt), sql`${purchases.due} > 0`, sql`${purchases.status}::text <> 'cancelled'`];
    if (supplierId) conds.push(eq(purchases.supplierId, supplierId));
    const rows = await tx
      .select({
        id: purchases.id,
        purchaseNo: purchases.purchaseNo,
        supplierId: purchases.supplierId,
        supplierName: suppliers.name,
        purchaseDate: purchases.purchaseDate,
        total: purchases.total,
        paid: purchases.paid,
        due: purchases.due,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(suppliers.id, purchases.supplierId))
      .where(and(...conds))
      .orderBy(asc(purchases.purchaseDate));
    return rows.map((r) => ({ ...r, total: toNum(r.total), paid: toNum(r.paid), due: toNum(r.due) }));
  });
}
