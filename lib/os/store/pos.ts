import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { withTenant } from "@/lib/db/client";
import {
  heldBills,
  members,
  productVariants,
  products,
  saleItemBatches,
  saleItems,
  salePayments,
  saleReturnItems,
  saleReturns,
  sales,
  storeCreditNotes,
  storeCustomers,
  users,
} from "@/lib/db/schema";
import { addDays, todayIST } from "@/lib/os/membership";
import {
  audit,
  clamp,
  getStoreSettings,
  likePattern,
  money,
  nextDocNo,
  qty3,
  round2,
  StoreError,
  toNum,
  verifyApprovalPin,
} from "./core";
import { applyStockChange } from "./inventory";

export type StoreActor = { userId: string; role: "owner" | "staff"; discountLimit: number };

export type StorePaymentMode =
  | "cash"
  | "upi"
  | "card"
  | "netbanking"
  | "cheque"
  | "online"
  | "store_credit";

export type CheckoutInput = {
  clientUuid?: string | null;
  customer?: {
    memberId?: string | null;
    customerId?: string | null;
    name?: string | null;
    phone?: string | null;
  } | null;
  items: { productId: string; variantId?: string | null; qty: number; discountPercent?: number; discountAmount?: number }[];
  billDiscount?: { type: "amount" | "percent"; value: number } | null;
  payments?: { mode: Exclude<StorePaymentMode, "store_credit">; amount: number; reference?: string | null }[];
  credit?: { amount?: number; dueDate?: string | null } | null;
  creditNoteId?: string | null;
  approval?: { pin: string; managerUserId?: string | null } | null;
  linkInvoiceId?: string | null;
  notes?: string | null;
};

export type SaleItemDetail = {
  id: string;
  productId: string;
  variantId: string | null;
  productName: string;
  sku: string | null;
  hsnCode: string | null;
  qty: number;
  price: number;
  mrp: number | null;
  discountAmount: number;
  gstPercent: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineTotal: number;
  costPrice: number;
  commissionPercent: number;
  commissionAmount: number;
  isFree: boolean;
  returnedQty: number;
  batches: { id: string; batchId: string; batchNo: string | null; expiryDate: string | null; qty: number; unitCost: number; returnedQty: number }[];
};

export type SalePaymentDetail = {
  id: string;
  mode: string;
  amount: number;
  reference: string | null;
  creditNoteId: string | null;
  paidAt: string;
  reversedAt: string | null;
  receivedBy: string | null;
};

export type SaleDetail = {
  id: string;
  invoiceNo: string;
  status: string;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  memberId: string | null;
  invoiceId: string | null;
  subtotal: number;
  discount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  roundOff: number;
  total: number;
  paid: number;
  due: number;
  dueDate: string | null;
  notes: string | null;
  discountReason: string | null;
  discountApprovedBy: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  items: SaleItemDetail[];
  payments: SalePaymentDetail[];
  updatedAt: string;
};

/**
 * Cost/margin fields are stripped when the caller does not have `store.cost.view`.
  * Fields are zeroed (shape preserved) so UI/types do not break - POS cashier
 * ko purchase cost ya margin kabhi na shows.
 */
export function hideSaleCost(sale: SaleDetail): SaleDetail {
  return {
    ...sale,
    items: sale.items.map((i) => ({
      ...i,
      costPrice: 0,
      commissionAmount: 0,
      batches: i.batches.map((b) => ({ ...b, unitCost: 0 })),
    })),
  };
}

/* --------------------------- customer helpers --------------------------- */

export async function resolveCustomer(
  tx: Db,
  gymId: string,
  actorId: string,
  input: NonNullable<CheckoutInput["customer"]>
): Promise<string | null> {
  if (input.customerId) {
    const [c] = await tx
      .select()
      .from(storeCustomers)
      .where(and(eq(storeCustomers.id, input.customerId), eq(storeCustomers.gymId, gymId), isNull(storeCustomers.deletedAt)))
      .limit(1);
    if (!c) throw new StoreError("CUSTOMER_NOT_FOUND", "Customer not found", 404);
    return c.id;
  }
  if (input.memberId) {
    const [existing] = await tx
      .select()
      .from(storeCustomers)
      .where(and(eq(storeCustomers.gymId, gymId), eq(storeCustomers.memberId, input.memberId)))
      .limit(1);
    if (existing) return existing.id;
    const [m] = await tx
      .select({ memberId: members.id, name: users.name, phone: users.phone })
      .from(members)
      .leftJoin(users, eq(users.id, members.userId))
      .where(and(eq(members.id, input.memberId), eq(members.gymId, gymId)))
      .limit(1);
    if (!m) throw new StoreError("MEMBER_NOT_FOUND", "Member not found", 404);
    const [created] = await tx
      .insert(storeCustomers)
      .values({
        gymId,
        memberId: m.memberId,
        customerType: "member",
        name: m.name ?? input.name ?? "Member",
        phone: m.phone ?? input.phone ?? null,
        createdBy: actorId,
      })
      .returning({ id: storeCustomers.id });
    return created.id;
  }
  const phone = input.phone?.trim() || null;
  if (phone) {
    const [existing] = await tx
      .select()
      .from(storeCustomers)
      .where(and(eq(storeCustomers.gymId, gymId), eq(storeCustomers.phone, phone), isNull(storeCustomers.deletedAt)))
      .limit(1);
    if (existing) return existing.id;
  }
  const name = input.name?.trim() || null;
  if (!name && !phone) return null;
  const [created] = await tx
    .insert(storeCustomers)
    .values({ gymId, customerType: "walk_in", name, phone, createdBy: actorId })
    .returning({ id: storeCustomers.id });
  return created.id;
}

/* -------------------------------- checkout -------------------------------- */

export async function checkout(gymId: string, actor: StoreActor, input: CheckoutInput): Promise<SaleDetail> {
  if (!input.items?.length) throw new StoreError("EMPTY_CART", "Cart is empty", 422);
  return withTenant(gymId, async (tx) => {
    // 1. Idempotency
    if (input.clientUuid) {
      const [existing] = await tx
        .select({ id: sales.id })
        .from(sales)
        .where(and(eq(sales.gymId, gymId), eq(sales.clientUuid, input.clientUuid)))
        .limit(1);
      if (existing) {
        const sale = await getSale(gymId, existing.id, tx);
        if (sale) return sale;
      }
    }

    const settings = await getStoreSettings(gymId, tx);
    const customerId = input.customer ? await resolveCustomer(tx, gymId, actor.userId, input.customer) : null;
    // Verified members get the special member price (when configured on a product).
    let isMemberCustomer = false;
    if (customerId) {
      const [cust] = await tx
        .select({ customerType: storeCustomers.customerType, memberId: storeCustomers.memberId })
        .from(storeCustomers)
        .where(and(eq(storeCustomers.id, customerId), eq(storeCustomers.gymId, gymId)))
        .limit(1);
      isMemberCustomer = !!cust && (cust.customerType === "member" || !!cust.memberId);
    }

    // 2. Lock products (ordered by id for deadlock safety)
    const productIds = [...new Set(input.items.map((i) => i.productId))].sort();
    const productRows = await tx
      .select()
      .from(products)
      .where(and(eq(products.gymId, gymId), inArray(products.id, productIds), isNull(products.deletedAt)))
      .orderBy(asc(products.id))
      .for("update");
    const prodMap = new Map(productRows.map((p) => [p.id, p]));
    for (const id of productIds) {
      if (!prodMap.has(id)) throw new StoreError("PRODUCT_NOT_FOUND", "Product not found", 404, { productId: id });
    }

    const variantIds = input.items.map((i) => i.variantId).filter(Boolean) as string[];
    const variantRows = variantIds.length
      ? await tx
          .select()
          .from(productVariants)
          .where(and(eq(productVariants.gymId, gymId), inArray(productVariants.id, variantIds), isNull(productVariants.deletedAt)))
      : [];
    const varMap = new Map(variantRows.map((v) => [v.id, v]));

    // variants existing for these products (to detect variant-required)
    const allVariants = await tx
      .select({ id: productVariants.id, productId: productVariants.productId })
      .from(productVariants)
      .where(and(eq(productVariants.gymId, gymId), inArray(productVariants.productId, productIds), isNull(productVariants.deletedAt)));
    const hasVarByProduct = new Set(allVariants.map((v) => v.productId));

    type Line = {
      productId: string;
      variantId: string | null;
      productName: string;
      sku: string | null;
      hsnCode: string | null;
      qty: number;
      price: number;
      mrp: number | null;
      discountAmount: number;
      gstPercent: number;
      taxInclusive: boolean;
      taxableValue: number;
      cgst: number;
      sgst: number;
      igst: number;
      tax: number;
      lineTotal: number;
      costPrice: number;
      commissionPercent: number;
      isFree: boolean;
    };

    // 3. Compute lines from DB prices
    const lines: Line[] = [];
    let grossValue = 0; // sum(price * qty) before any discount
    for (const item of input.items) {
      const p = prodMap.get(item.productId)!;
      if (p.status !== "active") throw new StoreError("PRODUCT_INACTIVE", `"${p.name}" inactive is`, 422);
      let variant: (typeof variantRows)[number] | null = null;
      if (item.variantId) {
        variant = varMap.get(item.variantId) ?? null;
        if (!variant || variant.productId !== p.id) throw new StoreError("VARIANT_NOT_FOUND", "Variant not found", 404);
        if (!variant.isActive) throw new StoreError("PRODUCT_INACTIVE", `"${p.name} — ${variant.name}" inactive is`, 422);
      } else if (hasVarByProduct.has(p.id)) {
        throw new StoreError("VARIANT_REQUIRED", `"${p.name}" for variant select`, 422);
      }
      const qty = toNum(item.qty);
      if (!(qty > 0)) throw new StoreError("INVALID_QTY", "Quantity must be greater than 0", 422);
      const memberP = p.memberPrice != null && toNum(p.memberPrice) > 0 ? toNum(p.memberPrice) : null;
      const basePrice = variant
        ? toNum(variant.price) || toNum(variant.mrp)
        : isMemberCustomer && memberP != null
          ? memberP
          : toNum(p.sellingPrice) || toNum(p.mrp);
      if (!(basePrice > 0)) throw new StoreError("INVALID_PRICE", `"${p.name}" ka selling price not set is`, 422);
      let discPct = clamp(toNum(item.discountPercent), 0, 100);
      if (p.maxDiscount != null) discPct = Math.min(discPct, toNum(p.maxDiscount));
      const gross = basePrice * qty;
      const discAmt = round2(gross * (discPct / 100));
      const net = round2(gross - discAmt);
      const gst = settings.taxEnabled ? toNum(p.gstPercent) : 0;
      let taxable: number;
      let tax: number;
      let lineTotal: number;
      if (p.taxInclusive) {
        taxable = round2(net / (1 + gst / 100));
        tax = round2(net - taxable);
        lineTotal = net;
      } else {
        taxable = net;
        tax = round2(net * (gst / 100));
        lineTotal = round2(net + tax);
      }
      grossValue += gross;
      lines.push({
        productId: p.id,
        variantId: variant?.id ?? null,
        productName: variant ? `${p.name} — ${variant.name}` : p.name,
        sku: variant?.sku ?? p.sku,
        hsnCode: p.hsnCode,
        qty,
        price: basePrice,
        mrp: variant ? toNum(variant.mrp) : toNum(p.mrp),
        discountAmount: discAmt,
        gstPercent: gst,
        taxInclusive: p.taxInclusive,
        taxableValue: taxable,
        cgst: 0,
        sgst: 0,
        igst: 0,
        tax,
        lineTotal,
        costPrice: 0,
        commissionPercent: toNum(p.trainerCommission),
        isFree: false,
      });
    }

    // 4. Bill-level discount, applied proportionally to lines
    const lineDiscountTotal = lines.reduce((s, l) => s + l.discountAmount, 0);
    const totalBeforeBillDisc = lines.reduce((s, l) => s + l.lineTotal, 0);
    let billDisc = 0;
    if (input.billDiscount && toNum(input.billDiscount.value) > 0) {
      billDisc =
        input.billDiscount.type === "percent"
          ? round2(totalBeforeBillDisc * (clamp(toNum(input.billDiscount.value), 0, 100) / 100))
          : round2(Math.min(toNum(input.billDiscount.value), totalBeforeBillDisc));
    }
    if (billDisc > 0 && totalBeforeBillDisc > 0) {
      const factor = (totalBeforeBillDisc - billDisc) / totalBeforeBillDisc;
      for (const l of lines) {
        l.taxableValue = round2(l.taxableValue * factor);
        l.cgst = 0;
        l.sgst = 0;
        l.igst = 0;
        l.tax = round2(l.tax * factor);
        l.lineTotal = round2(l.lineTotal * factor);
        l.discountAmount = round2(l.discountAmount + l.lineTotal * 0); // keep line discount; bill discount tracked at bill level
      }
      // recompute tax split from discounted totals per line
    }
    // tax split (intra-state CGST+SGST, each half; IGST unused without state info)
    for (const l of lines) {
      const tax = round2(l.tax);
      l.cgst = round2(tax / 2);
      l.sgst = round2(tax - l.cgst);
      l.igst = 0;
    }

    const subtotalGross = lines.reduce((s, l) => s + l.lineTotal, 0);
    const taxableValue = round2(lines.reduce((s, l) => s + l.taxableValue, 0));
    const cgst = round2(lines.reduce((s, l) => s + l.cgst, 0));
    const sgst = round2(lines.reduce((s, l) => s + l.sgst, 0));
    const igst = 0;
    const taxTotal = round2(cgst + sgst + igst);
    const rawTotal = round2(subtotalGross);
    const total = settings.roundOff ? Math.round(rawTotal) : rawTotal;
    const roundOff = round2(total - rawTotal);
    const billDiscountTotal = round2(lineDiscountTotal + billDisc);
    void subtotalGross;

    // 5. Discount limit → manager approval
    // Measure the actual discount given against the pre-discount gross. The
    // old formula compared gross with the tax-inclusive line total, so with
    // exclusive GST it under-reported (a 20% limit allowed ~32% discount).
    const effectiveDiscPct =
      grossValue > 0 ? ((lineDiscountTotal + billDisc) / grossValue) * 100 : 0;
    let discountApprovedBy: string | null = null;
    let discountReason: string | null = null;
    if (effectiveDiscPct > actor.discountLimit + 0.001 && actor.role !== "owner") {
      if (!input.approval?.pin) {
        throw new StoreError(
          "DISCOUNT_LIMIT_EXCEEDED",
          `Discount ${effectiveDiscPct.toFixed(1)}% exceeds your limit ${actor.discountLimit}% - manager PIN is required`,
          422,
          { requiredApproval: true, limit: actor.discountLimit, requested: round2(effectiveDiscPct) }
        );
      }
      const approver = await verifyApprovalPin(tx, gymId, input.approval);
      discountApprovedBy = approver.userId;
      discountReason = "Manager PIN approval";
    }

    // 6. Payments + credit note + udhaar
    const payRows = (input.payments ?? []).filter((p) => toNum(p.amount) > 0);
    const tendered = round2(payRows.reduce((s, p) => s + toNum(p.amount), 0));
    if (tendered > total + 0.01) {
      throw new StoreError("PAYMENT_EXCEEDS_TOTAL", "Payment cannot exceed the bill total", 422);
    }
    let creditNoteId: string | null = null;
    let creditApplied = 0;
    if (input.creditNoteId) {
      const [cn] = await tx
        .select()
        .from(storeCreditNotes)
        .where(and(eq(storeCreditNotes.id, input.creditNoteId), eq(storeCreditNotes.gymId, gymId)))
        .limit(1)
        .for("update");
      if (!cn) throw new StoreError("CREDIT_NOTE_NOT_FOUND", "Credit note not found", 404);
      if (cn.cancelledAt) throw new StoreError("CREDIT_NOTE_CANCELLED", "Credit note cancelled is", 422);
      if (cn.expiresAt && cn.expiresAt < todayIST()) throw new StoreError("CREDIT_NOTE_EXPIRED", "Credit note expire is done is", 422);
      if (customerId && cn.customerId !== customerId) {
        throw new StoreError("CREDIT_NOTE_CUSTOMER_MISMATCH", "Credit note belongs to a different customer", 422);
      }
      const bal = round2(toNum(cn.amount) - toNum(cn.usedAmount));
      creditApplied = round2(Math.min(bal, Math.max(0, total - tendered)));
      if (creditApplied > 0) {
        creditNoteId = cn.id;
        await tx
          .update(storeCreditNotes)
          .set({ usedAmount: money(toNum(cn.usedAmount) + creditApplied) })
          .where(eq(storeCreditNotes.id, cn.id));
      }
    }
    let due = round2(Math.max(0, total - tendered - creditApplied));
    if (due < 0.005) due = 0;
    let dueDate: string | null = null;
    if (due > 0) {
      if (creditApplied > 0 || !customerId) {
        if (!customerId) throw new StoreError("UDHAAR_MEMBER_ONLY", "Udhaar for customer/member select", 422);
      }
      const [cust] = await tx
        .select()
        .from(storeCustomers)
        .where(and(eq(storeCustomers.id, customerId), eq(storeCustomers.gymId, gymId)))
        .limit(1);
      if (!cust) throw new StoreError("CUSTOMER_NOT_FOUND", "Customer not found", 404);
      const limit = toNum(cust.creditLimit);
      if (limit <= 0) {
        throw new StoreError("CREDIT_LIMIT_EXCEEDED", "This customer's credit limit is not set — credit is not allowed", 422, {
          creditLimit: 0,
          outstanding: 0,
          newDue: due,
        });
      }
      const [outRow] = await tx
        .select({ s: sql<string>`coalesce(sum(${sales.due}), 0)` })
        .from(sales)
        .where(and(eq(sales.gymId, gymId), eq(sales.customerId, customerId), inArray(sales.status, ["due", "partial"])));
      const outstanding = round2(toNum(outRow?.s));
      if (outstanding + due > limit + 0.01) {
        throw new StoreError("CREDIT_LIMIT_EXCEEDED", `Credit limit of ₹${limit} would be exceeded (outstanding ₹${outstanding} + new ₹${due})`, 422, {
          creditLimit: limit,
          outstanding,
          newDue: due,
        });
      }
      dueDate = input.credit?.dueDate || (cust.creditDays > 0 ? addDays(todayIST(), cust.creditDays) : null);
    }
    const paid = round2(total - due);
    const status: "paid" | "partial" | "due" | "cancelled" = due <= 0 ? "paid" : paid > 0 ? "partial" : "due";

    // 7. Insert sale + items + FEFO batch allocation
    const invoiceNo = await nextDocNo(tx, gymId, "sale", settings.prefixSale);
    const [sale] = await tx
      .insert(sales)
      .values({
        gymId,
        memberId: input.customer?.memberId || null,
        customerId,
        invoiceId: input.linkInvoiceId || null,
        invoiceNo,
        subtotal: money(grossValue),
        discount: money(billDiscountTotal),
        taxableValue: money(taxableValue),
        cgst: money(cgst),
        sgst: money(sgst),
        igst: money(igst),
        tax: money(taxTotal),
        roundOff: money(roundOff),
        total: money(total),
        paid: money(paid),
        due: money(due),
        dueDate,
        status,
        notes: input.notes?.trim() || null,
        clientUuid: input.clientUuid || null,
        discountApprovedBy,
        discountReason,
        createdBy: actor.userId,
      })
      .returning({ id: sales.id });

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const [si] = await tx
        .insert(saleItems)
        .values({
          saleId: sale.id,
          productId: l.productId,
          variantId: l.variantId,
          qty: qty3(l.qty),
          price: money(l.price),
          productName: l.productName,
          sku: l.sku,
          hsnCode: l.hsnCode,
          mrp: l.mrp != null ? money(l.mrp) : null,
          discountAmount: money(l.discountAmount),
          gstPercent: money(l.gstPercent),
          taxInclusive: l.taxInclusive,
          taxableValue: money(l.taxableValue),
          cgst: money(l.cgst),
          sgst: money(l.sgst),
          igst: money(l.igst),
          lineTotal: money(l.lineTotal),
          costPrice: "0",
          commissionPercent: money(l.commissionPercent),
          commissionAmount: "0",
          sortOrder: i,
        })
        .returning({ id: saleItems.id });

      const chunks = await applyStockChange(tx, gymId, actor.userId, {
        productId: l.productId,
        variantId: l.variantId,
        qtyChange: -l.qty,
        type: "sale",
        referenceType: "sale",
        referenceId: sale.id,
        note: invoiceNo,
      });
      let cogs = 0;
      for (const ch of chunks) {
        cogs += ch.qty * ch.unitCost;
        if (ch.batchId) {
          await tx.insert(saleItemBatches).values({
            gymId,
            saleId: sale.id,
            saleItemId: si.id,
            batchId: ch.batchId,
            qty: qty3(ch.qty),
            unitCost: money(ch.unitCost),
          });
        }
      }
      const unitCost = l.qty > 0 ? cogs / l.qty : 0;
      const commissionAmt = round2((l.taxableValue * l.commissionPercent) / 100);
      await tx
        .update(saleItems)
        .set({ costPrice: money(unitCost), commissionAmount: money(commissionAmt) })
        .where(eq(saleItems.id, si.id));
    }

    // 8. Payments
    for (const p of payRows) {
      await tx.insert(salePayments).values({
        gymId,
        saleId: sale.id,
        mode: p.mode,
        amount: money(toNum(p.amount)),
        reference: p.reference?.trim() || null,
        receivedBy: actor.userId,
      });
    }
    if (creditNoteId && creditApplied > 0) {
      await tx.insert(salePayments).values({
        gymId,
        saleId: sale.id,
        mode: "store_credit",
        amount: money(creditApplied),
        creditNoteId,
        receivedBy: actor.userId,
      });
    }

    await audit(tx, gymId, actor.userId, "store.sale.create", "sales", sale.id, null, {
      invoiceNo,
      total,
      paid,
      due,
      items: lines.length,
    });

    const created = await getSale(gymId, sale.id, tx);
    if (!created) throw new StoreError("SALE_FAILED", "Sale could not be loaded", 500);
    return created;
  });
}

/* ------------------------------ sale queries ------------------------------ */

export async function getSale(gymId: string, id: string, tx?: Db): Promise<SaleDetail | null> {
  const run = async (db: Db) => {
    const [row] = await db
      .select({
        sale: sales,
        customerName: storeCustomers.name,
        customerPhone: storeCustomers.phone,
        createdByName: users.name,
      })
      .from(sales)
      .leftJoin(storeCustomers, eq(storeCustomers.id, sales.customerId))
      .leftJoin(users, eq(users.id, sales.createdBy))
      .where(and(eq(sales.id, id), eq(sales.gymId, gymId)))
      .limit(1);
    if (!row) return null;
    const s = row.sale;
    const [itemRows, payRows] = await Promise.all([
      db.select().from(saleItems).where(eq(saleItems.saleId, id)).orderBy(asc(saleItems.sortOrder)),
      db
        .select({ p: salePayments, receivedByName: users.name })
        .from(salePayments)
        .leftJoin(users, eq(users.id, salePayments.receivedBy))
        .where(eq(salePayments.saleId, id))
        .orderBy(asc(salePayments.paidAt)),
    ]);
    const itemIds = itemRows.map((i) => i.id);
    const batchRows = itemIds.length
      ? await db
          .select({
            id: saleItemBatches.id,
            saleItemId: saleItemBatches.saleItemId,
            batchId: saleItemBatches.batchId,
            batchNo: sql<string | null>`null`,
            expiryDate: sql<string | null>`null`,
            qty: saleItemBatches.qty,
            unitCost: saleItemBatches.unitCost,
            returnedQty: saleItemBatches.returnedQty,
          })
          .from(saleItemBatches)
          .where(and(eq(saleItemBatches.gymId, gymId), inArray(saleItemBatches.saleItemId, itemIds)))
      : [];
    return {
      id: s.id,
      invoiceNo: s.invoiceNo,
      status: s.status,
      customerId: s.customerId,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      memberId: s.memberId,
      invoiceId: s.invoiceId,
      subtotal: toNum(s.subtotal),
      discount: toNum(s.discount),
      taxableValue: toNum(s.taxableValue),
      cgst: toNum(s.cgst),
      sgst: toNum(s.sgst),
      igst: toNum(s.igst),
      tax: toNum(s.tax),
      roundOff: toNum(s.roundOff),
      total: toNum(s.total),
      paid: toNum(s.paid),
      due: toNum(s.due),
      dueDate: s.dueDate,
      notes: s.notes,
      discountReason: s.discountReason,
      discountApprovedBy: s.discountApprovedBy,
      cancelledAt: s.cancelledAt ? s.cancelledAt.toISOString() : null,
      cancelReason: s.cancelReason,
      createdBy: s.createdBy,
      createdByName: row.createdByName,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
      items: itemRows.map((i) => ({
        id: i.id,
        productId: i.productId,
        variantId: i.variantId,
        productName: i.productName ?? "",
        sku: i.sku,
        hsnCode: i.hsnCode,
        qty: toNum(i.qty),
        price: toNum(i.price),
        mrp: i.mrp == null ? null : toNum(i.mrp),
        discountAmount: toNum(i.discountAmount),
        gstPercent: toNum(i.gstPercent),
        taxableValue: toNum(i.taxableValue),
        cgst: toNum(i.cgst),
        sgst: toNum(i.sgst),
        igst: toNum(i.igst),
        lineTotal: toNum(i.lineTotal),
        costPrice: toNum(i.costPrice),
        commissionPercent: toNum(i.commissionPercent),
        commissionAmount: toNum(i.commissionAmount),
        isFree: i.isFree,
        returnedQty: toNum(i.returnedQty),
        batches: batchRows
          .filter((b) => b.saleItemId === i.id)
          .map((b) => ({
            id: b.id,
            batchId: b.batchId,
            batchNo: b.batchNo,
            expiryDate: b.expiryDate,
            qty: toNum(b.qty),
            unitCost: toNum(b.unitCost),
            returnedQty: toNum(b.returnedQty),
          })),
      })),
      payments: payRows.map((p) => ({
        id: p.p.id,
        mode: String(p.p.mode),
        amount: toNum(p.p.amount),
        reference: p.p.reference,
        creditNoteId: p.p.creditNoteId,
        paidAt: p.p.paidAt.toISOString(),
        reversedAt: p.p.reversedAt ? p.p.reversedAt.toISOString() : null,
        receivedBy: p.receivedByName ?? null,
      })),
    };
  };
  return tx ? run(tx) : withTenant(gymId, run);
}

export type SaleListRow = {
  id: string;
  invoiceNo: string;
  status: string;
  customerName: string | null;
  total: number;
  paid: number;
  due: number;
  dueDate: string | null;
  createdAt: string;
  createdByName: string | null;
  itemCount: number;
  paymentModes: string;
};

export async function listSales(
  gymId: string,
  opts: {
    from?: string;
    to?: string;
    status?: string;
    q?: string;
    customerId?: string;
    createdBy?: string;
    pendingOnly?: boolean;
    limit?: number;
  } = {}
): Promise<SaleListRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(sales.gymId, gymId)];
    if (opts.from) conds.push(sql`(${sales.createdAt} at time zone 'Asia/Kolkata')::date >= ${opts.from}`);
    if (opts.to) conds.push(sql`(${sales.createdAt} at time zone 'Asia/Kolkata')::date <= ${opts.to}`);
    if (opts.pendingOnly) conds.push(inArray(sales.status, ["due", "partial"]), sql`${sales.due} > 0`);
    else if (opts.status) conds.push(sql`${sales.status}::text = ${opts.status}`);
    if (opts.customerId) conds.push(eq(sales.customerId, opts.customerId));
    if (opts.createdBy) conds.push(eq(sales.createdBy, opts.createdBy));
    if (opts.q?.trim()) {
      const p = likePattern(opts.q.trim());
      conds.push(
        or(
          sql`${sales.invoiceNo} ilike ${p} escape '\\'`,
          sql`coalesce(${storeCustomers.name}, '') ilike ${p} escape '\\'`,
          sql`coalesce(${storeCustomers.phone}, '') ilike ${p} escape '\\'`
        )!
      );
    }
    const rows = await tx
      .select({
        id: sales.id,
        invoiceNo: sales.invoiceNo,
        status: sales.status,
        customerName: storeCustomers.name,
        total: sales.total,
        paid: sales.paid,
        due: sales.due,
        dueDate: sales.dueDate,
        createdAt: sales.createdAt,
        createdByName: users.name,
        itemCount: sql<string>`(select coalesce(sum(${saleItems.qty}), 0) from ${saleItems} where ${saleItems.saleId} = ${sales.id})`,
        paymentModes: sql<string>`coalesce((select string_agg(distinct ${salePayments.mode}::text, ', ') from ${salePayments} where ${salePayments.saleId} = ${sales.id} and ${salePayments.reversedAt} is null), '')`,
      })
      .from(sales)
      .leftJoin(storeCustomers, eq(storeCustomers.id, sales.customerId))
      .leftJoin(users, eq(users.id, sales.createdBy))
      .where(and(...conds))
      .orderBy(desc(sales.createdAt))
      .limit(opts.limit ?? 200);
    return rows.map((r) => ({
      id: r.id,
      invoiceNo: r.invoiceNo,
      status: r.status,
      customerName: r.customerName,
      total: toNum(r.total),
      paid: toNum(r.paid),
      due: toNum(r.due),
      dueDate: r.dueDate,
      createdAt: r.createdAt.toISOString(),
      createdByName: r.createdByName,
      itemCount: toNum(r.itemCount),
      paymentModes: r.paymentModes,
    }));
  });
}

/* ------------------------------ cancel sale ------------------------------ */

export async function cancelSale(
  gymId: string,
  actor: StoreActor,
  id: string,
  input: { reason: string; approval?: { pin: string; managerUserId?: string | null } | null }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [sale] = await tx
      .select()
      .from(sales)
      .where(and(eq(sales.id, id), eq(sales.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!sale) throw new StoreError("NOT_FOUND", "Sale not found", 404);
    if (sale.status === "cancelled") throw new StoreError("ALREADY_CANCELLED", "Sale already cancelled is", 409);
    const reason = input.reason?.trim();
    if (!reason) throw new StoreError("REASON_REQUIRED", "Cancel reason is required", 422);

    const items = await tx.select().from(saleItems).where(eq(saleItems.saleId, id));
    const itemIds = items.map((i) => i.id);
    const sib = itemIds.length
      ? await tx.select().from(saleItemBatches).where(and(eq(saleItemBatches.gymId, gymId), inArray(saleItemBatches.saleItemId, itemIds)))
      : [];
    for (const b of sib) {
      const restorable = toNum(b.qty) - toNum(b.returnedQty);
      if (restorable > 0) {
        await applyStockChange(tx, gymId, actor.userId, {
          productId: (items.find((i) => i.id === b.saleItemId))!.productId,
          variantId: (items.find((i) => i.id === b.saleItemId))!.variantId,
          batchId: b.batchId,
          qtyChange: restorable,
          type: "sale_return",
          referenceType: "sale_cancel",
          referenceId: id,
          note: `Cancel: ${reason}`,
          unitCost: toNum(b.unitCost),
        });
      }
    }
    // restore credit notes used on this sale
    const pays = await tx.select().from(salePayments).where(eq(salePayments.saleId, id));
    for (const p of pays) {
      if (p.creditNoteId && !p.reversedAt) {
        const [cn] = await tx.select().from(storeCreditNotes).where(eq(storeCreditNotes.id, p.creditNoteId)).limit(1);
        if (cn) {
          const restored = Math.max(0, toNum(cn.usedAmount) - toNum(p.amount));
          await tx.update(storeCreditNotes).set({ usedAmount: money(restored) }).where(eq(storeCreditNotes.id, cn.id));
        }
      }
    }
    await tx
      .update(salePayments)
      .set({ reversedAt: new Date() })
      .where(and(eq(salePayments.saleId, id), isNull(salePayments.reversedAt)));
    await tx
      .update(sales)
      .set({
        status: "cancelled",
        cancelledAt: new Date(),
        cancelledBy: actor.userId,
        cancelReason: reason,
        due: "0",
        updatedAt: new Date(),
      })
      .where(eq(sales.id, id));
    await audit(tx, gymId, actor.userId, "store.sale.cancel", "sales", id, { status: sale.status, total: sale.total }, { reason });
  });
}

/* --------------------------- collect payment --------------------------- */

export async function collectPayment(
  gymId: string,
  actor: StoreActor,
  saleId: string,
  payments: { mode: Exclude<StorePaymentMode, "store_credit">; amount: number; reference?: string | null }[]
): Promise<{ paid: number; due: number; status: string }> {
  const clean = payments.filter((p) => toNum(p.amount) > 0);
  if (!clean.length) throw new StoreError("EMPTY_PAYMENT", "Payment amount required", 422);
  return withTenant(gymId, async (tx) => {
    const [sale] = await tx
      .select()
      .from(sales)
      .where(and(eq(sales.id, saleId), eq(sales.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!sale) throw new StoreError("NOT_FOUND", "Sale not found", 404);
    if (sale.status === "cancelled") throw new StoreError("SALE_CANCELLED", "Cancelled sale par payment not le can", 409);
    const amount = round2(clean.reduce((s, p) => s + toNum(p.amount), 0));
    const due = toNum(sale.due);
    if (due <= 0) throw new StoreError("NOTHING_DUE", "This bill has no due amount", 409);
    if (amount > due + 0.01) throw new StoreError("PAYMENT_EXCEEDS_DUE", `Payment cannot exceed the due (₹${due})`, 422);
    for (const p of clean) {
      await tx.insert(salePayments).values({
        gymId,
        saleId,
        mode: p.mode,
        amount: money(toNum(p.amount)),
        reference: p.reference?.trim() || null,
        receivedBy: actor.userId,
      });
    }
    const newPaid = round2(toNum(sale.paid) + amount);
    const newDue = round2(Math.max(0, due - amount));
    const status = newDue <= 0.005 ? "paid" : newPaid > 0 ? "partial" : "due";
    await tx
      .update(sales)
      .set({ paid: money(newPaid), due: newDue < 0.005 ? "0" : money(newDue), status, updatedAt: new Date() })
      .where(eq(sales.id, saleId));
    await audit(tx, gymId, actor.userId, "store.sale.collect", "sales", saleId, { due, paid: sale.paid }, { amount, newDue });
    return { paid: newPaid, due: newDue < 0.005 ? 0 : newDue, status };
  });
}

/* ------------------------------ sale returns ------------------------------ */

export type ReturnInput = {
  saleId: string;
  items: { saleItemId: string; qty: number; restockQty?: number; reason?: "damaged" | "wrong_item" | "expired" | "customer_refused" | "other" }[];
  refundMode: "cash" | "upi" | "card" | "netbanking" | "credit_note";
  reason?: string | null;
};

export async function createSaleReturn(
  gymId: string,
  actor: StoreActor,
  input: ReturnInput
): Promise<{ id: string; returnNo: string; total: number; refundAmount: number; restoreDue: number; creditNoteId: string | null }> {
  if (!input.items?.length) throw new StoreError("EMPTY", "Return for kam se kam ek item is required", 422);
  return withTenant(gymId, async (tx) => {
    const [sale] = await tx
      .select()
      .from(sales)
      .where(and(eq(sales.id, input.saleId), eq(sales.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!sale) throw new StoreError("NOT_FOUND", "Sale not found", 404);
    if (sale.status === "cancelled") throw new StoreError("SALE_CANCELLED", "Cancelled sale ka return cannot be done", 409);
    const settings = await getStoreSettings(gymId, tx);
    const items = await tx.select().from(saleItems).where(eq(saleItems.saleId, sale.id));
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const sibRows = await tx.select().from(saleItemBatches).where(eq(saleItemBatches.saleId, sale.id));

    type RetLine = {
      item: typeof items[number];
      qty: number;
      restockQty: number;
      damagedQty: number;
      reason: "damaged" | "wrong_item" | "expired" | "customer_refused" | "other";
      taxableValue: number;
      cgst: number;
      sgst: number;
      igst: number;
      lineRefund: number;
    };
    const retLines: RetLine[] = [];
    // Ek hi sale item multiple lines me aa can - cumulative track do,
    // otherwise over-return/refund could happen against stale returnedQty.
    const seenReturnQty = new Map<string, number>();
    for (const r of input.items) {
      const it = itemMap.get(r.saleItemId);
      if (!it) throw new StoreError("ITEM_NOT_FOUND", "Sale item not found", 404);
      const qty = toNum(r.qty);
      const itemQty = toNum(it.qty);
      const alreadyRequested = seenReturnQty.get(it.id) ?? 0;
      const remaining = itemQty - toNum(it.returnedQty) - alreadyRequested;
      if (!(qty > 0)) throw new StoreError("INVALID_QTY", "Return qty must be greater than 0", 422);
      if (qty > remaining + 0.0005) {
        throw new StoreError("RETURN_QTY_EXCEEDED", `Only ${remaining} qty can be returned for "${it.productName}"`, 422);
      }
      seenReturnQty.set(it.id, alreadyRequested + qty);
      const restockQty = r.restockQty == null ? qty : clamp(toNum(r.restockQty), 0, qty);
      const ratio = qty / itemQty;
      retLines.push({
        item: it,
        qty,
        restockQty,
        damagedQty: round2(qty - restockQty) > 0 ? qty - restockQty : 0,
        reason: r.reason ?? "other",
        taxableValue: round2(toNum(it.taxableValue) * ratio),
        cgst: round2(toNum(it.cgst) * ratio),
        sgst: round2(toNum(it.sgst) * ratio),
        igst: round2(toNum(it.igst) * ratio),
        lineRefund: round2(toNum(it.lineTotal) * ratio),
      });
    }
    const totalRefund = round2(retLines.reduce((s, l) => s + l.lineRefund, 0));
    const saleDue = toNum(sale.due);
    const restoreDue = round2(Math.min(saleDue, totalRefund));
    const refundAmount = round2(totalRefund - restoreDue);
    if (input.refundMode === "credit_note" && refundAmount > 0 && !sale.customerId) {
      throw new StoreError("CUSTOMER_REQUIRED", "Credit note for customer is required", 422);
    }
    const returnNo = await nextDocNo(tx, gymId, "sale_return", settings.prefixSaleReturn);
    const [ret] = await tx
      .insert(saleReturns)
      .values({
        gymId,
        returnNo,
        saleId: sale.id,
        customerId: sale.customerId,
        reason: input.reason?.trim() || null,
        refundMode: input.refundMode,
        subtotal: money(retLines.reduce((s, l) => s + l.taxableValue, 0)),
        cgst: money(retLines.reduce((s, l) => s + l.cgst, 0)),
        sgst: money(retLines.reduce((s, l) => s + l.sgst, 0)),
        igst: money(retLines.reduce((s, l) => s + l.igst, 0)),
        tax: money(retLines.reduce((s, l) => s + l.cgst + l.sgst + l.igst, 0)),
        total: money(totalRefund),
        refundAmount: money(refundAmount),
        restoreDue: money(restoreDue),
        status: "completed",
        processedBy: actor.userId,
      })
      .returning({ id: saleReturns.id });

    for (const l of retLines) {
      await tx
        .update(saleItems)
        // SQL increment: same item ki multiple return lines ek dusre ko overwrite na do.
        .set({ returnedQty: sql`${saleItems.returnedQty} + ${qty3(l.qty)}::numeric` })
        .where(eq(saleItems.id, l.item.id));

      const lots = sibRows
        .filter((b) => b.saleItemId === l.item.id)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      let toAllocate = l.qty;
      let restockLeft = l.restockQty;
      for (const lot of lots) {
        if (toAllocate <= 0.0005) break;
        const cap = toNum(lot.qty) - toNum(lot.returnedQty);
        if (cap <= 0.0005) continue;
        const take = Math.min(cap, toAllocate);
        const restockPart = Math.min(take, restockLeft);
        const damagedPart = take - restockPart;
        restockLeft -= restockPart;
        toAllocate -= take;
        await tx
          .update(saleItemBatches)
          .set({ returnedQty: qty3(toNum(lot.returnedQty) + take) })
          .where(eq(saleItemBatches.id, lot.id));
        if (restockPart > 0) {
          await applyStockChange(tx, gymId, actor.userId, {
            productId: l.item.productId,
            variantId: l.item.variantId,
            batchId: lot.batchId,
            qtyChange: restockPart,
            type: "sale_return",
            referenceType: "sale_return",
            referenceId: ret.id,
            note: returnNo,
            unitCost: toNum(lot.unitCost),
          });
        }
        const frac = take / l.qty;
        await tx.insert(saleReturnItems).values({
          gymId,
          returnId: ret.id,
          saleItemId: l.item.id,
          productId: l.item.productId,
          variantId: l.item.variantId,
          batchId: lot.batchId,
          qty: qty3(take),
          restockQty: qty3(restockPart),
          damagedQty: qty3(damagedPart),
          taxableValue: money(l.taxableValue * frac),
          cgst: money(l.cgst * frac),
          sgst: money(l.sgst * frac),
          igst: money(l.igst * frac),
          lineRefund: money(l.lineRefund * frac),
          reason: l.reason,
        });
      }
      if (toAllocate > 0.0005) {
        // Legacy sale without batch allocation rows
        const restockPart = Math.min(toAllocate, restockLeft);
        const damagedPart = toAllocate - restockPart;
        let batchId: string | null = null;
        if (restockPart > 0) {
          const chunks = await applyStockChange(tx, gymId, actor.userId, {
            productId: l.item.productId,
            variantId: l.item.variantId,
            qtyChange: restockPart,
            type: "sale_return",
            referenceType: "sale_return",
            referenceId: ret.id,
            note: returnNo,
            unitCost: toNum(l.item.costPrice),
          });
          batchId = chunks[0]?.batchId ?? null;
        }
        const frac = toAllocate / l.qty;
        await tx.insert(saleReturnItems).values({
          gymId,
          returnId: ret.id,
          saleItemId: l.item.id,
          productId: l.item.productId,
          variantId: l.item.variantId,
          batchId,
          qty: qty3(toAllocate),
          restockQty: qty3(restockPart),
          damagedQty: qty3(damagedPart),
          taxableValue: money(l.taxableValue * frac),
          cgst: money(l.cgst * frac),
          sgst: money(l.sgst * frac),
          igst: money(l.igst * frac),
          lineRefund: money(l.lineRefund * frac),
          reason: l.reason,
        });
      }
    }

    let creditNoteId: string | null = null;
    if (input.refundMode === "credit_note" && refundAmount > 0 && sale.customerId) {
      const cnNo = await nextDocNo(tx, gymId, "credit_note", settings.prefixCreditNote);
      const [cn] = await tx
        .insert(storeCreditNotes)
        .values({
          gymId,
          creditNoteNo: cnNo,
          customerId: sale.customerId,
          returnId: ret.id,
          amount: money(refundAmount),
          note: `Refund against ${returnNo}`,
          createdBy: actor.userId,
        })
        .returning({ id: storeCreditNotes.id });
      creditNoteId = cn.id;
      await tx.update(saleReturns).set({ creditNoteId: cn.id }).where(eq(saleReturns.id, ret.id));
    }

    if (restoreDue > 0) {
      const newDue = round2(Math.max(0, saleDue - restoreDue));
      const paid = toNum(sale.paid);
      const newStatus = newDue <= 0.005 ? "paid" : paid > 0 ? "partial" : "due";
      await tx
        .update(sales)
        .set({ due: newDue < 0.005 ? "0" : money(newDue), status: newStatus, updatedAt: new Date() })
        .where(eq(sales.id, sale.id));
    }
    await audit(tx, gymId, actor.userId, "store.sale.return", "sale_returns", ret.id, null, {
      returnNo,
      saleId: sale.id,
      total: totalRefund,
      refundAmount,
      restoreDue,
      refundMode: input.refundMode,
    });
    return { id: ret.id, returnNo, total: totalRefund, refundAmount, restoreDue, creditNoteId };
  });
}

export type ReturnListRow = {
  id: string;
  returnNo: string;
  saleId: string;
  invoiceNo: string;
  customerName: string | null;
  refundMode: string;
  total: number;
  refundAmount: number;
  restoreDue: number;
  status: string;
  reason: string | null;
  createdAt: string;
  creditNoteId: string | null;
};

export async function listSaleReturns(
  gymId: string,
  opts: { from?: string; to?: string; limit?: number } = {}
): Promise<ReturnListRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(saleReturns.gymId, gymId)];
    if (opts.from) conds.push(sql`(${saleReturns.createdAt} at time zone 'Asia/Kolkata')::date >= ${opts.from}`);
    if (opts.to) conds.push(sql`(${saleReturns.createdAt} at time zone 'Asia/Kolkata')::date <= ${opts.to}`);
    const rows = await tx
      .select({
        r: saleReturns,
        invoiceNo: sales.invoiceNo,
        customerName: storeCustomers.name,
      })
      .from(saleReturns)
      .innerJoin(sales, eq(sales.id, saleReturns.saleId))
      .leftJoin(storeCustomers, eq(storeCustomers.id, saleReturns.customerId))
      .where(and(...conds))
      .orderBy(desc(saleReturns.createdAt))
      .limit(opts.limit ?? 100);
    return rows.map((x) => ({
      id: x.r.id,
      returnNo: x.r.returnNo,
      saleId: x.r.saleId,
      invoiceNo: x.invoiceNo,
      customerName: x.customerName,
      refundMode: String(x.r.refundMode),
      total: toNum(x.r.total),
      refundAmount: toNum(x.r.refundAmount),
      restoreDue: toNum(x.r.restoreDue),
      status: x.r.status,
      reason: x.r.reason,
      createdAt: x.r.createdAt.toISOString(),
      creditNoteId: x.r.creditNoteId,
    }));
  });
}

/* ------------------------------- held bills ------------------------------- */

export type HeldBillRow = {
  id: string;
  label: string | null;
  customerId: string | null;
  cartJson: unknown;
  note: string | null;
  createdAt: string;
};

export async function listHeldBills(gymId: string, staffUserId: string): Promise<HeldBillRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(heldBills)
      .where(and(eq(heldBills.gymId, gymId), eq(heldBills.staffId, staffUserId)))
      .orderBy(desc(heldBills.createdAt))
      .limit(30);
    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      customerId: r.customerId,
      cartJson: r.cartJson,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
    }));
  });
}

export async function saveHeldBill(
  gymId: string,
  staffUserId: string,
  input: { label?: string | null; customerId?: string | null; cartJson: unknown; note?: string | null }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(heldBills)
      .values({
        gymId,
        staffId: staffUserId,
        label: input.label?.trim() || null,
        customerId: input.customerId || null,
        cartJson: (input.cartJson ?? {}) as object,
        note: input.note?.trim() || null,
      })
      .returning({ id: heldBills.id });
    return { id: row.id };
  });
}

export async function deleteHeldBill(gymId: string, staffUserId: string, id: string, isOwner = false): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const conds = [eq(heldBills.id, id), eq(heldBills.gymId, gymId)];
    if (!isOwner) conds.push(eq(heldBills.staffId, staffUserId));
    const del = await tx.delete(heldBills).where(and(...conds)).returning({ id: heldBills.id });
    if (!del.length) throw new StoreError("NOT_FOUND", "Held bill not found", 404);
  });
}

/* ------------------------------- customers ------------------------------- */

export type CustomerRow = {
  id: string;
  memberId: string | null;
  customerType: "member" | "walk_in";
  name: string;
  phone: string | null;
  email: string | null;
  creditLimit: number;
  creditDays: number;
  notes: string | null;
  outstanding: number;
  totalPurchases: number;
  billCount: number;
  lastPurchaseAt: string | null;
  createdAt: string;
};

export async function listCustomers(
  gymId: string,
  opts: { q?: string; type?: "member" | "walk_in"; hasDue?: boolean; limit?: number } = {}
): Promise<CustomerRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(storeCustomers.gymId, gymId), isNull(storeCustomers.deletedAt)];
    if (opts.type) conds.push(eq(storeCustomers.customerType, opts.type));
    if (opts.q?.trim()) {
      const p = likePattern(opts.q.trim());
      conds.push(
        or(
          sql`coalesce(${storeCustomers.name}, '') ilike ${p} escape '\\'`,
          sql`coalesce(${storeCustomers.phone}, '') ilike ${p} escape '\\'`,
          sql`coalesce(${storeCustomers.email}, '') ilike ${p} escape '\\'`
        )!
      );
    }
    const rows = await tx
      .select({
        c: storeCustomers,
        outstanding: sql<string>`coalesce((select sum(${sales.due}) from ${sales} where ${sales.customerId} = ${storeCustomers.id} and ${sales.status} in ('due','partial')), 0)`,
        totalPurchases: sql<string>`coalesce((select sum(${sales.total}) from ${sales} where ${sales.customerId} = ${storeCustomers.id} and ${sales.status} <> 'cancelled'), 0)`,
        billCount: sql<string>`(select count(*) from ${sales} where ${sales.customerId} = ${storeCustomers.id} and ${sales.status} <> 'cancelled')`,
        lastPurchaseAt: sql<string | null>`(select max(${sales.createdAt})::text from ${sales} where ${sales.customerId} = ${storeCustomers.id} and ${sales.status} <> 'cancelled')`,
      })
      .from(storeCustomers)
      .where(and(...conds))
      .orderBy(desc(storeCustomers.updatedAt))
      .limit(opts.limit ?? 300);
    const out = rows.map((r) => ({
      id: r.c.id,
      memberId: r.c.memberId,
      customerType: r.c.customerType,
      name: r.c.name ?? (r.c.customerType === "member" ? "Member" : "Walk-in"),
      phone: r.c.phone,
      email: r.c.email,
      creditLimit: toNum(r.c.creditLimit),
      creditDays: r.c.creditDays,
      notes: r.c.notes,
      outstanding: toNum(r.outstanding),
      totalPurchases: toNum(r.totalPurchases),
      billCount: Number(r.billCount ?? 0),
      lastPurchaseAt: r.lastPurchaseAt,
      createdAt: r.c.createdAt.toISOString(),
    }));
    return opts.hasDue ? out.filter((c) => c.outstanding > 0) : out;
  });
}

export async function createCustomer(
  gymId: string,
  actorId: string,
  input: { name: string; phone?: string | null; email?: string | null; creditLimit?: number; creditDays?: number; notes?: string | null }
): Promise<{ id: string; existing: boolean }> {
  const name = input.name.trim();
  const phone = input.phone?.trim() || null;
  if (!name && !phone) throw new StoreError("INVALID_NAME", "Customer ka naam ya phone required", 422);
  return withTenant(gymId, async (tx) => {
    if (phone) {
      const [ex] = await tx
        .select()
        .from(storeCustomers)
        .where(and(eq(storeCustomers.gymId, gymId), eq(storeCustomers.phone, phone), isNull(storeCustomers.deletedAt)))
        .limit(1);
      if (ex) return { id: ex.id, existing: true };
    }
    const [row] = await tx
      .insert(storeCustomers)
      .values({
        gymId,
        customerType: "walk_in",
        name: name || null,
        phone,
        email: input.email?.trim() || null,
        creditLimit: money(Math.max(0, input.creditLimit ?? 0)),
        creditDays: Math.max(0, Math.min(180, Math.round(input.creditDays ?? 0))),
        notes: input.notes?.trim() || null,
        createdBy: actorId,
      })
      .returning({ id: storeCustomers.id });
    await audit(tx, gymId, actorId, "store.customer.create", "store_customers", row.id, null, { name, phone });
    return { id: row.id, existing: false };
  });
}

export async function updateCustomer(
  gymId: string,
  actorId: string,
  id: string,
  input: { name?: string | null; phone?: string | null; email?: string | null; creditLimit?: number; creditDays?: number; notes?: string | null }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(storeCustomers)
      .where(and(eq(storeCustomers.id, id), eq(storeCustomers.gymId, gymId), isNull(storeCustomers.deletedAt)))
      .limit(1);
    if (!existing) throw new StoreError("NOT_FOUND", "Customer not found", 404);
    const patch: Partial<typeof storeCustomers.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) patch.name = input.name?.trim() || null;
    if (input.phone !== undefined) patch.phone = input.phone?.trim() || null;
    if (input.email !== undefined) patch.email = input.email?.trim() || null;
    if (input.creditLimit !== undefined) patch.creditLimit = money(Math.max(0, input.creditLimit));
    if (input.creditDays !== undefined) patch.creditDays = Math.max(0, Math.min(180, Math.round(input.creditDays)));
    if (input.notes !== undefined) patch.notes = input.notes?.trim() || null;
    await tx.update(storeCustomers).set(patch).where(eq(storeCustomers.id, id));
    await audit(tx, gymId, actorId, "store.customer.update", "store_customers", id, existing, patch);
  });
}

export type PosCustomerOption = {
  id: string | null; // store_customers.id (null for an unlinked member)
  memberId: string | null;
  name: string;
  phone: string | null;
  type: "member" | "walk_in";
  outstanding: number;
  creditLimit: number;
};

/** Unified POS customer picker: linked store customers + unlinked gym members. */
export async function searchPosCustomers(gymId: string, q: string, limit = 15): Promise<PosCustomerOption[]> {
  return withTenant(gymId, async (tx) => {
    const term = q.trim();
    const p = likePattern(term);
    const conds = [eq(storeCustomers.gymId, gymId), isNull(storeCustomers.deletedAt)];
    if (term) {
      conds.push(
        or(
          sql`coalesce(${storeCustomers.name}, '') ilike ${p} escape '\\'`,
          sql`coalesce(${storeCustomers.phone}, '') ilike ${p} escape '\\'`
        )!
      );
    }
    const rows = await tx
      .select({
        c: storeCustomers,
        outstanding: sql<string>`coalesce((select sum(${sales.due}) from ${sales} where ${sales.customerId} = ${storeCustomers.id} and ${sales.status} in ('due','partial')), 0)`,
      })
      .from(storeCustomers)
      .where(and(...conds))
      .orderBy(asc(storeCustomers.name))
      .limit(limit);
    const out: PosCustomerOption[] = rows.map((r) => ({
      id: r.c.id,
      memberId: r.c.memberId,
      name: r.c.name ?? "Member",
      phone: r.c.phone,
      type: r.c.customerType,
      outstanding: toNum(r.outstanding),
      creditLimit: toNum(r.c.creditLimit),
    }));
    if (term && out.length < limit) {
      const mConds = [eq(members.gymId, gymId), sql`${storeCustomers.id} is null`];
      mConds.push(
        or(
          sql`coalesce(${users.name}, '') ilike ${p} escape '\\'`,
          sql`coalesce(${users.phone}, '') ilike ${p} escape '\\'`
        )!
      );
      const memRows = await tx
        .select({ memberId: members.id, name: users.name, phone: users.phone })
        .from(members)
        .leftJoin(users, eq(users.id, members.userId))
        .leftJoin(storeCustomers, eq(storeCustomers.memberId, members.id))
        .where(and(...mConds))
        .limit(limit - out.length);
      for (const m of memRows) {
        out.push({
          id: null,
          memberId: m.memberId,
          name: m.name ?? "Member",
          phone: m.phone,
          type: "member",
          outstanding: 0,
          creditLimit: 0,
        });
      }
    }
    return out;
  });
}

export type CreditNoteRow = {
  id: string;
  creditNoteNo: string;
  customerId: string;
  customerName: string | null;
  amount: number;
  usedAmount: number;
  balance: number;
  expiresAt: string | null;
  note: string | null;
  cancelledAt: string | null;
  createdAt: string;
};

export async function listCreditNotes(gymId: string, opts: { customerId?: string; activeOnly?: boolean } = {}): Promise<CreditNoteRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(storeCreditNotes.gymId, gymId)];
    if (opts.customerId) conds.push(eq(storeCreditNotes.customerId, opts.customerId));
    if (opts.activeOnly) conds.push(isNull(storeCreditNotes.cancelledAt));
    const rows = await tx
      .select({ cn: storeCreditNotes, customerName: storeCustomers.name })
      .from(storeCreditNotes)
      .leftJoin(storeCustomers, eq(storeCustomers.id, storeCreditNotes.customerId))
      .where(and(...conds))
      .orderBy(desc(storeCreditNotes.createdAt))
      .limit(200);
    const today = todayIST();
    const mapped = rows.map((r) => ({
      id: r.cn.id,
      creditNoteNo: r.cn.creditNoteNo,
      customerId: r.cn.customerId,
      customerName: r.customerName,
      amount: toNum(r.cn.amount),
      usedAmount: toNum(r.cn.usedAmount),
      balance: round2(toNum(r.cn.amount) - toNum(r.cn.usedAmount)),
      expiresAt: r.cn.expiresAt,
      note: r.cn.note,
      cancelledAt: r.cn.cancelledAt ? r.cn.cancelledAt.toISOString() : null,
      createdAt: r.cn.createdAt.toISOString(),
    }));
    return opts.activeOnly
      ? mapped.filter((c) => !c.cancelledAt && c.balance > 0 && (!c.expiresAt || c.expiresAt >= today))
      : mapped;
  });
}

/** Card-ready POS catalog row (price, stock, badges, variant chips, FEFO expiry). */
export type PosCatalogRow = {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  price: number;
  mrp: number;
  memberPrice: number | null;
  gstPercent: number;
  taxInclusive: boolean;
  stock: number;
  reorderLevel: number;
  unit: string;
  categoryName: string | null;
  brandName: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  keyInfo: string | null;
  foodType: string;
  goalTags: string[];
  servingsPerContainer: number | null;
  isBestSeller: boolean;
  isAuthentic: boolean;
  isCombo: boolean;
  verifyUrl: string | null;
  expiryDate: string | null;
  batchNo: string | null;
  maxDiscount: number | null;
  /** Avg cost — only populated when the caller has `store.cost.view`. */
  cost: number | null;
  variants: {
    id: string;
    name: string;
    flavour: string | null;
    size: string | null;
    price: number;
    mrp: number;
    stock: number;
    barcode: string | null;
  }[];
};

/** Products + card fields for the POS screen. */
export async function posCatalog(gymId: string, q = "", opts: { includeCost?: boolean } = {}): Promise<PosCatalogRow[]> {
  return withTenant(gymId, async (tx) => {
    const { listProducts } = await import("./products");
    const rows = await listProducts(gymId, { q, status: "active", limit: 200 }, tx);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      sku: r.sku,
      barcode: r.barcode,
      price: r.sellingPrice || r.mrp,
      mrp: r.mrp,
      memberPrice: r.memberPrice,
      gstPercent: r.gstPercent,
      taxInclusive: r.taxInclusive,
      stock: r.stock,
      reorderLevel: r.reorderLevel,
      unit: r.unit,
      categoryName: r.categoryName,
      brandName: r.brandName,
      imageUrl: r.imageUrl,
      imageUrls: r.imageUrls,
      keyInfo: r.keyInfo,
      foodType: r.foodType,
      goalTags: r.goalTags,
      servingsPerContainer: r.servingsPerContainer,
      isBestSeller: r.isBestSeller,
      isAuthentic: r.isAuthentic,
      isCombo: r.isCombo,
      verifyUrl: r.verifyUrl,
      expiryDate: r.earliestExpiry,
      batchNo: r.earliestBatchNo,
      maxDiscount: r.maxDiscount,
      cost: opts.includeCost ? r.avgCost || r.costPrice : null,
      variants: r.cardVariants,
    }));
  });
}
