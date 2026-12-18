import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { withTenant, type Db } from "@/lib/db/client";
import {
  members,
  orderItems,
  orderPayments,
  orderStatusHistory,
  orders,
  productVariants,
  products,
  sales,
  stockReservations,
  storeCoupons,
  storeCustomers,
  subscriptions,
  users,
} from "@/lib/db/schema";
import { cancelSale, checkout } from "./pos";
import { createRazorpayOrder, fetchRazorpayOrderAmountPaise } from "@/lib/os/razorpay";
import { todayIST } from "@/lib/os/membership";
import { audit, getStoreSettings, money, nextDocNo, qty3, round2, StoreError, toNum } from "./core";
import { validateCoupon } from "./coupons";
import { awardLoyalty, customerForMember, redeemLoyalty, refundLoyalty } from "./loyalty";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type OrderStatus =
  | "payment_pending"
  | "payment_submitted"
  | "need_correction"
  | "confirmed"
  | "ready_for_pickup"
  | "completed"
  | "rejected"
  | "cancelled";

export type OrderPaymentStatus = "pending" | "submitted" | "verified" | "rejected" | "refunded" | "partial";

export type OrderItemView = {
  id: string;
  productId: string;
  variantId: string | null;
  name: string;
  variantName: string | null;
  qty: number;
  price: number;
  tax: number;
  lineTotal: number;
};

export type OrderPaymentView = {
  id: string;
  amount: number;
  utr: string | null;
  paidAt: string | null;
  proofUrl: string | null;
  proofType: string;
  status: string;
  note: string | null;
  createdAt: string;
};

export type OrderHistoryView = { status: string; note: string | null; createdAt: string };

export type MemberOrderView = {
  id: string;
  orderNo: string;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  fulfillmentType: string;
  deliveryAddress: string | null;
  deliveryCharge: number;
  loyaltyPoints: number;
  payLater: boolean;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  amountPaid: number;
  pickupCode: string | null;
  note: string | null;
  adminNote: string | null;
  rejectionReason: string | null;
  reservedUntil: string | null;
  invoiceNo: string | null;
  saleId: string | null;
  createdAt: string;
  confirmedAt: string | null;
  readyAt: string | null;
  completedAt: string | null;
  items: OrderItemView[];
  payments: OrderPaymentView[];
  history: OrderHistoryView[];
};

export type AdminOrderRow = MemberOrderView & {
  memberId: string;
  memberName: string;
  memberPhone: string | null;
  memberCode: string | null;
  memberStatus: string | null;
  itemCount: number;
  latestUtr: string | null;
};

/** Auto-cancel + release reservation if payment proof is not submitted within 45 min. */
// Reservation timeout comes from store settings (`orders.reserve_minutes`).

async function addHistory(
  tx: Db,
  gymId: string,
  orderId: string,
  status: string,
  changedBy: string | null,
  note?: string | null
) {
  await tx.insert(orderStatusHistory).values({ gymId, orderId, status, changedBy, note: note ?? null });
}

async function releaseReservations(tx: Db, gymId: string, orderId: string) {
  await tx
    .update(stockReservations)
    .set({ released: true })
    .where(
      and(
        eq(stockReservations.gymId, gymId),
        eq(stockReservations.orderId, orderId),
        eq(stockReservations.released, false),
        eq(stockReservations.consumed, false)
      )
    );
}

async function consumeReservations(tx: Db, gymId: string, orderId: string) {
  await tx
    .update(stockReservations)
    .set({ consumed: true })
    .where(
      and(
        eq(stockReservations.gymId, gymId),
        eq(stockReservations.orderId, orderId),
        eq(stockReservations.released, false),
        eq(stockReservations.consumed, false)
      )
    );
}

/** Lazy timeout sweep - runs on every list/detail read, no cron required. */
async function expireStaleTx(tx: Db, gymId: string): Promise<void> {
  const stale = await tx
    .update(orders)
    .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(orders.gymId, gymId),
        inArray(orders.status, ["payment_pending", "need_correction"]),
        lt(orders.reservedUntil, new Date())
      )
    )
    .returning({ id: orders.id, memberId: orders.memberId, loyaltyPoints: orders.loyaltyPoints });
  for (const o of stale) {
    await releaseReservations(tx, gymId, o.id);
    await tx
      .update(orderPayments)
      .set({ status: "rejected" })
      .where(and(eq(orderPayments.orderId, o.id), eq(orderPayments.status, "submitted")));
    const refunded = o.loyaltyPoints > 0 ? await refundLoyalty(tx, gymId, { memberId: o.memberId, points: o.loyaltyPoints }) : 0;
    if (refunded > 0) await tx.update(orders).set({ loyaltyPoints: 0 }).where(eq(orders.id, o.id));
    await addHistory(
      tx,
      gymId,
      o.id,
      "cancelled",
      null,
      refunded > 0 ? `Payment timeout - auto cancelled (${refunded} loyalty points refunded)` : "Payment timeout - auto cancelled"
    );
  }
}

export async function expireStaleOrders(gymId: string): Promise<void> {
  await withTenant(gymId, (tx) => expireStaleTx(tx, gymId));
}

async function reservedByProduct(tx: Db, gymId: string, productIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (!productIds.length) return map;
  const rows = await tx
    .select({ productId: stockReservations.productId, variantId: stockReservations.variantId, qty: stockReservations.qty })
    .from(stockReservations)
    .where(
      and(
        eq(stockReservations.gymId, gymId),
        inArray(stockReservations.productId, productIds),
        eq(stockReservations.released, false),
        eq(stockReservations.consumed, false)
      )
    );
  for (const r of rows) {
    const key = `${r.productId}:${r.variantId ?? ""}`;
    map.set(key, (map.get(key) ?? 0) + toNum(r.qty));
  }
  return map;
}

function money0(v: number): string {
  return (Math.round(v * 100) / 100).toFixed(2);
}

/* ------------------------------------------------------------------ */
/* Member: place order                                                 */
/* ------------------------------------------------------------------ */

export type PlaceOrderInput = {
  items: { productId: string; variantId?: string | null; qty: number }[];
  note?: string | null;
  fulfillmentType?: "pickup" | "delivery";
  deliveryAddress?: string | null;
  couponCode?: string | null;
  redeemPoints?: number;
  payLater?: boolean;
};

export async function placeMemberOrder(
  gymId: string,
  userId: string,
  input: PlaceOrderInput
): Promise<{ id: string; orderNo: string; total: number; reservedUntil: string }> {
  // Merge duplicate lines (same product+variant) so reservations stay unique.
  const merged = new Map<string, { productId: string; variantId: string | null; qty: number }>();
  for (const it of input.items ?? []) {
    const qty = Math.floor(toNum(it.qty));
    if (!it.productId || qty <= 0) continue;
    const key = `${it.productId}:${it.variantId ?? ""}`;
    const cur = merged.get(key);
    if (cur) cur.qty += qty;
    else merged.set(key, { productId: it.productId, variantId: it.variantId ?? null, qty });
  }
  const items = [...merged.values()];
  if (!items.length) throw new StoreError("EMPTY", "Cart is empty", 422);
  const fulfillmentType = input.fulfillmentType === "delivery" ? "delivery" : "pickup";
  const deliveryAddress = input.deliveryAddress?.trim() || null;
  if (fulfillmentType === "delivery" && !deliveryAddress) {
    throw new StoreError("ADDRESS_REQUIRED", "Delivery address is required", 422);
  }

  return withTenant(gymId, async (tx) => {
    await expireStaleTx(tx, gymId);

    const [m] = await tx
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.gymId, gymId), eq(members.userId, userId), isNull(members.deletedAt)))
      .limit(1);
    if (!m) throw new StoreError("MEMBER_NOT_FOUND", "Member profile not found", 404);

    // Plan-free products: items with isFreeWithPlan are free when the member has an active subscription.
    const [planRow] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(subscriptions)
      .where(and(eq(subscriptions.memberId, m.id), eq(subscriptions.status, "active"), sql`${subscriptions.end} >= ${todayIST()}`));
    const hasActivePlan = Number(planRow?.n ?? 0) > 0;

    const settings = await getStoreSettings(gymId, tx);
    const productIds = [...new Set(items.map((i) => i.productId))].sort();
    const prodRows = await tx
      .select()
      .from(products)
      .where(and(eq(products.gymId, gymId), inArray(products.id, productIds), isNull(products.deletedAt)))
      .orderBy(asc(products.id))
      .for("update");
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));

    const variantIds = items.map((i) => i.variantId).filter(Boolean) as string[];
    const varRows = variantIds.length
      ? await tx
          .select()
          .from(productVariants)
          .where(and(eq(productVariants.gymId, gymId), inArray(productVariants.id, variantIds), isNull(productVariants.deletedAt)))
      : [];
    const varMap = new Map(varRows.map((v) => [v.id, v]));
    // Products with variants require a variant - otherwise checkout would fail at confirmation.
    const allVariantRows = await tx
      .select({ productId: productVariants.productId })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.gymId, gymId),
          inArray(productVariants.productId, productIds),
          isNull(productVariants.deletedAt),
          eq(productVariants.isActive, true)
        )
      );
    const hasVarByProduct = new Set(allVariantRows.map((v) => v.productId));
    const reserved = await reservedByProduct(tx, gymId, productIds);

    const reserveMinutes = Math.min(24 * 60, Math.max(5, Number(settings.orderReserveMinutes) || 45));
    const expiresAt = new Date(Date.now() + reserveMinutes * 60_000);
    let subtotal = 0;
    let taxTotal = 0;
    let rawTotal = 0;
    const lineRows: {
      productId: string;
      variantId: string | null;
      nameSnapshot: string;
      variantName: string | null;
      qty: number;
      price: number;
      discount: number;
      tax: number;
      lineTotal: number;
      costPriceSnapshot: number;
    }[] = [];

    for (const it of items) {
      const p = prodMap.get(it.productId);
      if (!p || p.status !== "active" || !p.showInMemberApp) {
        throw new StoreError("PRODUCT_NOT_FOUND", "Product is not available", 404);
      }
      const variant = it.variantId ? varMap.get(it.variantId) ?? null : null;
      if (it.variantId && (!variant || variant.productId !== p.id || !variant.isActive)) {
        throw new StoreError("VARIANT_NOT_FOUND", "Variant is not available", 404);
      }
      if (!it.variantId && hasVarByProduct.has(p.id)) {
        throw new StoreError("VARIANT_REQUIRED", `Select a flavour/size for "${p.name}"`, 422);
      }
      const key = `${p.id}:${it.variantId ?? ""}`;
      const stockLeft = (variant ? toNum(variant.stock) : toNum(p.stock)) - (reserved.get(key) ?? 0);
      if (stockLeft < it.qty) {
        throw new StoreError(
          "OUT_OF_STOCK",
          `Only ${Math.max(0, Math.floor(stockLeft))} in stock for "${variant ? `${p.name} - ${variant.name}` : p.name}"`,
          409
        );
      }
      const isPlanFree = p.isFreeWithPlan && hasActivePlan;
      const memberP = p.memberPrice != null && toNum(p.memberPrice) > 0 ? toNum(p.memberPrice) : null;
      const price = isPlanFree
        ? 0
        : variant
          ? toNum(variant.price) || toNum(variant.mrp)
          : memberP ?? (toNum(p.sellingPrice) || toNum(p.mrp));
      if (!isPlanFree && !(price > 0)) throw new StoreError("INVALID_PRICE", `Price is not set for "${p.name}"`, 422);

      const gross = round2(price * it.qty);
      const gst = settings.taxEnabled ? toNum(p.gstPercent) : 0;
      let tax: number;
      let lineTotal: number;
      if (p.taxInclusive) {
        const taxable = round2(gross / (1 + gst / 100));
        tax = round2(gross - taxable);
        lineTotal = gross;
        subtotal += taxable;
      } else {
        tax = round2(gross * (gst / 100));
        lineTotal = round2(gross + tax);
        subtotal += gross;
      }
      taxTotal += tax;
      rawTotal += lineTotal;
      lineRows.push({
        productId: p.id,
        variantId: variant?.id ?? null,
        nameSnapshot: p.name,
        variantName: variant?.name ?? null,
        qty: it.qty,
        price,
        discount: 0,
        tax,
        lineTotal,
        costPriceSnapshot: variant ? toNum(variant.avgCost) || toNum(variant.costPrice) : toNum(p.avgCost) || toNum(p.costPrice),
      });
    }

    subtotal = round2(subtotal);
    taxTotal = round2(taxTotal);
    rawTotal = round2(rawTotal);
    let discount = 0;
    let coupon: { id: string; code: string } | null = null;
    if (input.couponCode?.trim()) {
      const c = await validateCoupon(tx, gymId, input.couponCode, rawTotal);
      discount = c.discount;
      coupon = { id: c.id, code: c.code };
    }
    // Loyalty redemption (1 point = ₹1), capped by balance and payable amount.
    let loyaltyUsed = 0;
    const wantPoints = Math.floor(Number(input.redeemPoints) || 0);
    if (settings.loyaltyEnabled && wantPoints > 0) {
      const cust = await customerForMember(tx, gymId, m.id);
      if (cust) {
        loyaltyUsed = await redeemLoyalty(
          tx,
          gymId,
          cust.id,
          Math.min(wantPoints, Math.floor(round2(rawTotal - discount))),
          "Redeemed on member order"
        );
        discount = round2(discount + loyaltyUsed);
      }
    }
    const payable = round2(rawTotal - discount);
    const total = settings.roundOff ? Math.round(payable) : payable;

    // Add-to-account (pay later): owner ki permission + credit limit check.
    let payLater = false;
    if (input.payLater) {
      if (!settings.memberOrderAllowDue) {
        throw new StoreError("DUE_NOT_ALLOWED", "Add to account is not allowed for online orders", 403);
      }
      const cust = await customerForMember(tx, gymId, m.id);
      if (!cust) throw new StoreError("CUSTOMER_NOT_FOUND", "Store account not found", 404);
      const [custRow] = await tx
        .select({ creditLimit: storeCustomers.creditLimit })
        .from(storeCustomers)
        .where(eq(storeCustomers.id, cust.id))
        .limit(1)
        .for("update");
      const [dueRow] = await tx
        .select({ due: sql<number>`coalesce(sum(${sales.due}), 0)::numeric` })
        .from(sales)
        .where(and(eq(sales.gymId, gymId), eq(sales.customerId, cust.id), ne(sales.status, "cancelled")));
      const used = Number(dueRow?.due ?? 0);
      const limit = Number(custRow?.creditLimit ?? 0);
      if (limit > 0 && used + total > limit + 0.005) {
        throw new StoreError("CREDIT_LIMIT", `Credit limit ₹${limit} would be exceeded (already used ₹${used})`, 422);
      }
      payLater = true;
    }

    const orderNo = await nextDocNo(tx, gymId, "member_order", "ORD");
    const [created] = await tx
      .insert(orders)
      .values({
        gymId,
        orderNo,
        memberId: m.id,
        status: "payment_pending",
        paymentStatus: "pending",
        fulfillmentType,
        deliveryAddress: fulfillmentType === "delivery" ? deliveryAddress : null,
        deliveryCharge: "0",
        subtotal: money0(subtotal),
        discount: money0(discount),
        couponId: coupon?.id ?? null,
        couponCode: coupon?.code ?? null,
        loyaltyPoints: loyaltyUsed,
        payLater,
        tax: money0(taxTotal),
        total: money0(total),
        note: input.note?.trim() || null,
        reservedUntil: expiresAt,
      })
      .returning({ id: orders.id });

    await tx.insert(orderItems).values(
      lineRows.map((l) => ({
        gymId,
        orderId: created.id,
        ...l,
        qty: qty3(l.qty),
        price: money(l.price),
        discount: money(l.discount),
        tax: money(l.tax),
        lineTotal: money(l.lineTotal),
        costPriceSnapshot: money(l.costPriceSnapshot),
      }))
    );
    await tx.insert(stockReservations).values(
      lineRows.map((l) => ({
        gymId,
        orderId: created.id,
        productId: l.productId,
        variantId: l.variantId,
        qty: qty3(l.qty),
        expiresAt,
      }))
    );
    await addHistory(tx, gymId, created.id, "payment_pending", null, "Order placed");

    return { id: created.id, orderNo, total, reservedUntil: expiresAt.toISOString() };
  });
}

/* ------------------------------------------------------------------ */
/* Member: list / detail                                               */
/* ------------------------------------------------------------------ */

async function ordersViewByIds(gymId: string, ids: string[]): Promise<Map<string, { items: OrderItemView[]; payments: OrderPaymentView[]; history: OrderHistoryView[] }>> {
  const out = new Map<string, { items: OrderItemView[]; payments: OrderPaymentView[]; history: OrderHistoryView[] }>();
  for (const id of ids) out.set(id, { items: [], payments: [], history: [] });
  if (!ids.length) return out;

  const itemRows = await orderItemsSelect(gymId, ids);
  for (const r of itemRows) {
    out.get(r.orderId)?.items.push({
      id: r.id,
      productId: r.productId,
      variantId: r.variantId,
      name: r.nameSnapshot,
      variantName: r.variantName,
      qty: toNum(r.qty),
      price: toNum(r.price),
      tax: toNum(r.tax),
      lineTotal: toNum(r.lineTotal),
    });
  }
  const payRows = await orderPaymentsSelect(gymId, ids);
  for (const p of payRows) {
    out.get(p.orderId)?.payments.push({
      id: p.id,
      amount: toNum(p.amount),
      utr: p.utr,
      paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      proofUrl: p.proofUrl,
      proofType: p.proofType,
      status: p.status,
      note: p.note,
      createdAt: p.createdAt.toISOString(),
    });
  }
  const histRows = await orderHistorySelect(gymId, ids);
  for (const h of histRows) {
    out.get(h.orderId)?.history.push({ status: h.status, note: h.note, createdAt: h.createdAt.toISOString() });
  }
  return out;
}

async function orderItemsSelect(gymId: string, ids: string[]) {
  return withTenant(gymId, (tx) =>
    tx
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.gymId, gymId), inArray(orderItems.orderId, ids)))
      .orderBy(asc(orderItems.id))
  );
}

async function orderPaymentsSelect(gymId: string, ids: string[]) {
  return withTenant(gymId, (tx) =>
    tx
      .select()
      .from(orderPayments)
      .where(and(eq(orderPayments.gymId, gymId), inArray(orderPayments.orderId, ids)))
      .orderBy(desc(orderPayments.createdAt))
  );
}

async function orderHistorySelect(gymId: string, ids: string[]) {
  return withTenant(gymId, (tx) =>
    tx
      .select()
      .from(orderStatusHistory)
      .where(and(eq(orderStatusHistory.gymId, gymId), inArray(orderStatusHistory.orderId, ids)))
      .orderBy(asc(orderStatusHistory.createdAt))
  );
}

function mapOrder(o: typeof orders.$inferSelect, extras: { items: OrderItemView[]; payments: OrderPaymentView[]; history: OrderHistoryView[]; invoiceNo?: string | null }): MemberOrderView {
  return {
    id: o.id,
    orderNo: o.orderNo,
    status: o.status as OrderStatus,
    paymentStatus: o.paymentStatus as OrderPaymentStatus,
    fulfillmentType: o.fulfillmentType,
    deliveryAddress: o.deliveryAddress,
    deliveryCharge: toNum(o.deliveryCharge),
    loyaltyPoints: o.loyaltyPoints,
    payLater: o.payLater,
    subtotal: toNum(o.subtotal),
    discount: toNum(o.discount),
    tax: toNum(o.tax),
    total: toNum(o.total),
    amountPaid: toNum(o.amountPaid),
    pickupCode: o.pickupCode,
    note: o.note,
    adminNote: o.adminNote,
    rejectionReason: o.rejectionReason,
    reservedUntil: o.reservedUntil ? o.reservedUntil.toISOString() : null,
    invoiceNo: extras.invoiceNo ?? null,
    saleId: o.saleId,
    createdAt: o.createdAt.toISOString(),
    confirmedAt: o.confirmedAt ? o.confirmedAt.toISOString() : null,
    readyAt: o.readyAt ? o.readyAt.toISOString() : null,
    completedAt: o.completedAt ? o.completedAt.toISOString() : null,
    items: extras.items,
    payments: extras.payments,
    history: extras.history,
  };
}

async function invoiceNoBySaleId(gymId: string, saleIds: string[]): Promise<Map<string, string>> {
  if (!saleIds.length) return new Map();
  const rows = await withTenant(gymId, (tx) =>
    tx
      .select({ id: sales.id, invoiceNo: sales.invoiceNo })
      .from(sales)
      .where(and(eq(sales.gymId, gymId), inArray(sales.id, saleIds)))
  );
  return new Map(rows.map((r) => [r.id, r.invoiceNo]));
}

export async function listMemberOrders(gymId: string, memberId: string): Promise<MemberOrderView[]> {
  await expireStaleOrders(gymId);
  const rows = await withTenant(gymId, (tx) =>
    tx
      .select()
      .from(orders)
      .where(and(eq(orders.gymId, gymId), eq(orders.memberId, memberId)))
      .orderBy(desc(orders.createdAt))
      .limit(50)
  );
  if (!rows.length) return [];
  const extras = await ordersViewByIds(gymId, rows.map((r) => r.id));
  const invMap = await invoiceNoBySaleId(gymId, rows.map((r) => r.saleId).filter(Boolean) as string[]);
  return rows.map((o) => mapOrder(o, { ...(extras.get(o.id) ?? { items: [], payments: [], history: [] }), invoiceNo: o.saleId ? invMap.get(o.saleId) ?? null : null }));
}

export async function getMemberOrder(gymId: string, memberId: string, orderId: string): Promise<MemberOrderView | null> {
  await expireStaleOrders(gymId);
  const [o] = await withTenant(gymId, (tx) =>
    tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.gymId, gymId), eq(orders.memberId, memberId)))
      .limit(1)
  );
  if (!o) return null;
  const extras = await ordersViewByIds(gymId, [o.id]);
  const invMap = await invoiceNoBySaleId(gymId, o.saleId ? [o.saleId] : []);
  return mapOrder(o, { ...(extras.get(o.id) ?? { items: [], payments: [], history: [] }), invoiceNo: o.saleId ? invMap.get(o.saleId) ?? null : null });
}

/* ------------------------------------------------------------------ */
/* Member: payment proof / cancel                                      */
/* ------------------------------------------------------------------ */

export type ProofInput = { utr: string; amount: number; paidAt?: string | null; proofUrl: string; proofType?: string; note?: string | null };

export async function submitOrderProof(
  gymId: string,
  memberId: string,
  orderId: string,
  input: ProofInput
): Promise<void> {
  const utr = input.utr?.trim();
  const proofUrl = input.proofUrl?.trim();
  const amount = round2(toNum(input.amount));
  if (!utr || utr.length < 4) throw new StoreError("INVALID_UTR", "Valid UTR / Transaction ID required", 422);
  if (!proofUrl) throw new StoreError("PROOF_REQUIRED", "Payment proof upload is required", 422);
  if (!(amount > 0)) throw new StoreError("INVALID_AMOUNT", "Enter the amount paid", 422);

  await withTenant(gymId, async (tx) => {
    await expireStaleTx(tx, gymId);
    const [o] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.gymId, gymId), eq(orders.memberId, memberId)))
      .limit(1)
      .for("update");
    if (!o) throw new StoreError("NOT_FOUND", "Order not found", 404);
    if (o.status !== "payment_pending" && o.status !== "need_correction") {
      throw new StoreError("INVALID_STATE", "Payment proof can no longer be submitted for this order", 409);
    }
    // Friendly duplicate UTR check (the unique index below is the safety net).
    const [dup] = await tx
      .select({ id: orderPayments.id })
      .from(orderPayments)
      .where(
        and(
          eq(orderPayments.gymId, gymId),
          sql`lower(${orderPayments.utr}) = ${utr.toLowerCase()}`,
          inArray(orderPayments.status, ["submitted", "verified"])
        )
      )
      .limit(1);
    if (dup) throw new StoreError("DUPLICATE_UTR", "Ye UTR first submit has already been done", 409);
    try {
      await tx.insert(orderPayments).values({
        gymId,
        orderId,
        amount: money0(amount),
        utr,
        paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
        proofUrl,
        proofType: input.proofType === "pdf" ? "pdf" : "image",
        status: "submitted",
        note: input.note?.trim() || null,
      });
    } catch (e) {
      const err = e as { code?: string; cause?: { code?: string } };
      if (err?.code === "23505" || err?.cause?.code === "23505") {
        throw new StoreError("DUPLICATE_UTR", "Ye UTR first submit has already been done", 409);
      }
      throw e;
    }
    await tx
      .update(orders)
      .set({
        status: "payment_submitted",
        paymentStatus: "submitted",
        amountPaid: money0(Math.max(toNum(o.amountPaid), amount)),
        rejectionReason: null,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));
    await addHistory(tx, gymId, orderId, "payment_submitted", null, `Proof submitted - UTR ${utr}`);
  });
}

export async function cancelMemberOrder(gymId: string, memberId: string, orderId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await expireStaleTx(tx, gymId);
    const [o] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.gymId, gymId), eq(orders.memberId, memberId)))
      .limit(1)
      .for("update");
    if (!o) throw new StoreError("NOT_FOUND", "Order not found", 404);
    if (o.status !== "payment_pending" && o.status !== "need_correction") {
      throw new StoreError("INVALID_STATE", "This order can no longer be cancelled - please contact support", 409);
    }
    await releaseReservations(tx, gymId, orderId);
    await tx
      .update(orderPayments)
      .set({ status: "rejected" })
      .where(and(eq(orderPayments.orderId, orderId), eq(orderPayments.status, "submitted")));
    if (o.loyaltyPoints > 0) await refundLoyalty(tx, gymId, { memberId: o.memberId, points: o.loyaltyPoints });
    await tx
      .update(orders)
      .set({ status: "cancelled", cancelledAt: new Date(), loyaltyPoints: 0, updatedAt: new Date() })
      .where(eq(orders.id, orderId));
    await addHistory(tx, gymId, orderId, "cancelled", null, "Member cancelled the order");
  });
}

/* ------------------------------------------------------------------ */
/* Admin: list / detail                                               */
/* ------------------------------------------------------------------ */

export async function listAdminOrders(gymId: string, status?: string): Promise<AdminOrderRow[]> {
  await expireStaleOrders(gymId);
  const rows = await withTenant(gymId, (tx) =>
    tx
      .select({
        o: orders,
        memberName: users.name,
        memberPhone: users.phone,
        memberCode: members.memberCode,
        memberStatus: members.status,
      })
      .from(orders)
      .innerJoin(members, eq(members.id, orders.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .where(and(eq(orders.gymId, gymId), status && status !== "all" ? eq(orders.status, status) : sql`true`))
      .orderBy(desc(orders.createdAt))
      .limit(100)
  );
  if (!rows.length) return [];
  const extras = await ordersViewByIds(gymId, rows.map((r) => r.o.id));
  const invMap = await invoiceNoBySaleId(gymId, rows.map((r) => r.o.saleId).filter(Boolean) as string[]);
  return rows.map((r) => {
    const base = mapOrder(r.o, { ...(extras.get(r.o.id) ?? { items: [], payments: [], history: [] }), invoiceNo: r.o.saleId ? invMap.get(r.o.saleId) ?? null : null });
    return {
      ...base,
      memberId: r.o.memberId,
      memberName: r.memberName ?? "Member",
      memberPhone: r.memberPhone,
      memberCode: r.memberCode,
      memberStatus: r.memberStatus,
      itemCount: base.items.length,
      latestUtr: base.payments[0]?.utr ?? null,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Admin: actions                                                     */
/* ------------------------------------------------------------------ */

function pickupCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

async function lockOrder(tx: Db, gymId: string, orderId: string) {
  const [o] = await tx
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.gymId, gymId)))
    .limit(1)
    .for("update");
  if (!o) throw new StoreError("NOT_FOUND", "Order not found", 404);
  return o;
}

export async function confirmMemberOrder(
  gymId: string,
  actorUserId: string,
  orderId: string
): Promise<MemberOrderView> {
  // Claim under lock: only one of two concurrent confirms will check out.
  const claimed = await withTenant(gymId, async (tx) => {
    const o = await lockOrder(tx, gymId, orderId);
    // Pay-later (account due) orders can be confirmed directly by admin.
    if (o.status !== "payment_submitted" && !(o.payLater && o.status === "payment_pending")) {
      throw new StoreError("INVALID_STATE", "Only payment-submitted orders can be confirmed", 409);
    }
    await tx.update(orders).set({ confirmedAt: new Date(), updatedAt: new Date() }).where(eq(orders.id, orderId));
    const [pay] = await tx
      .select()
      .from(orderPayments)
      .where(and(eq(orderPayments.orderId, orderId), eq(orderPayments.gymId, gymId), eq(orderPayments.status, "submitted")))
      .orderBy(desc(orderPayments.createdAt))
      .limit(1);
    const lines = await tx.select().from(orderItems).where(and(eq(orderItems.orderId, orderId), eq(orderItems.gymId, gymId)));
    return { o, pay, lines };
  });

  try {
    const sale = await checkout(
      gymId,
      { userId: actorUserId, role: "owner", discountLimit: 100 },
      {
        customer: { memberId: claimed.o.memberId },
        items: claimed.lines.map((l) => ({ productId: l.productId, variantId: l.variantId ?? undefined, qty: toNum(l.qty) })),
        payments: claimed.o.payLater
          ? []
          : [{ mode: "upi", amount: toNum(claimed.o.amountPaid), reference: claimed.pay?.utr ?? undefined }],
        // Carry the coupon discount onto the sale, otherwise the invoice total would exceed the order total.
        billDiscount: toNum(claimed.o.discount) > 0 ? { type: "amount", value: toNum(claimed.o.discount) } : null,
        notes: `Member Order ${claimed.o.orderNo} · UTR: ${claimed.pay?.utr ?? "-"}`,
      }
    );
    const code = pickupCode();
    const paid = toNum(claimed.o.amountPaid);
    const saleTotal = sale.total;
    await withTenant(gymId, async (tx) => {
      if (claimed.pay) {
        await tx
          .update(orderPayments)
          .set({ status: "verified", verifiedBy: actorUserId, verifiedAt: new Date() })
          .where(eq(orderPayments.id, claimed.pay.id));
      }
      await consumeReservations(tx, gymId, orderId);
      if (claimed.o.couponId) {
        await tx
          .update(storeCoupons)
          .set({ usedCount: sql`${storeCoupons.usedCount} + 1`, updatedAt: new Date() })
          .where(eq(storeCoupons.id, claimed.o.couponId));
      }
      await tx
        .update(orders)
        .set({
          status: "confirmed",
          paymentStatus: claimed.o.payLater ? "partial" : paid >= saleTotal - 0.005 ? "verified" : "partial",
          pickupCode: code,
          saleId: sale.id,
          total: money0(saleTotal),
          adminNote:
            Math.abs(saleTotal - toNum(claimed.o.total)) > 0.005
              ? `Price changed at confirm: order ₹${toNum(claimed.o.total)} vs invoice ₹${saleTotal}`
              : claimed.o.adminNote,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, orderId));
      await addHistory(
        tx,
        gymId,
        orderId,
        "confirmed",
        actorUserId,
        claimed.o.payLater
          ? `Invoice ${sale.invoiceNo} · added to member account · pickup code generated`
          : `Invoice ${sale.invoiceNo} · pickup code generated`
      );
      await audit(tx, gymId, actorUserId, "store.member_order.confirm", "orders", orderId, { status: claimed.o.status }, { saleId: sale.id });
      // Loyalty earn on the confirmed sale (if enabled).
      const settings = await getStoreSettings(gymId, tx);
      if (settings.loyaltyEnabled && sale.customerId) {
        await awardLoyalty(tx, gymId, {
          customerId: sale.customerId,
          saleId: sale.id,
          total: saleTotal,
          pointsPerRupee: toNum(settings.pointsPerRupee),
          createdBy: actorUserId,
        });
      }
    });
    try {
      const { notifyMemberUser } = await import("@/lib/os/notifications");
      await notifyMemberUser(gymId, claimed.o.memberId, {
        title: "Store order confirmed",
        body: `${claimed.o.orderNo} is confirmed. Pickup code: ${code}`,
        url: "/member/store",
      });
    } catch {
      /* best-effort */
    }
    const view = await getMemberOrder(gymId, claimed.o.memberId, orderId);
    if (!view) throw new StoreError("NOT_FOUND", "Order not found", 404);
    return view;
  } catch (e) {
    await withTenant(gymId, async (tx) => {
      await tx.update(orders).set({ confirmedAt: null, updatedAt: new Date() }).where(eq(orders.id, orderId));
    }).catch(() => {});
    throw e;
  }
}

export async function rejectMemberOrder(
  gymId: string,
  actorUserId: string,
  orderId: string,
  reason: string
): Promise<void> {
  const why = reason?.trim();
  if (!why) throw new StoreError("REASON_REQUIRED", "Rejection reason is required", 422);
  await withTenant(gymId, async (tx) => {
    const o = await lockOrder(tx, gymId, orderId);
    if (!["payment_submitted", "need_correction", "payment_pending"].includes(o.status)) {
      throw new StoreError("INVALID_STATE", "This order can no longer be rejected", 409);
    }
    await tx
      .update(orderPayments)
      .set({ status: "rejected", verifiedBy: actorUserId, verifiedAt: new Date() })
      .where(and(eq(orderPayments.orderId, orderId), eq(orderPayments.status, "submitted")));
    await releaseReservations(tx, gymId, orderId);
    if (o.loyaltyPoints > 0) await refundLoyalty(tx, gymId, { memberId: o.memberId, points: o.loyaltyPoints });
    await tx
      .update(orders)
      .set({ status: "rejected", paymentStatus: "rejected", rejectionReason: why, loyaltyPoints: 0, updatedAt: new Date() })
      .where(eq(orders.id, orderId));
    await addHistory(tx, gymId, orderId, "rejected", actorUserId, why);
    await audit(tx, gymId, actorUserId, "store.member_order.reject", "orders", orderId, null, { reason: why });
  });
  try {
    const { notifyMemberUser } = await import("@/lib/os/notifications");
    const [o] = await withTenant(gymId, (tx) =>
      tx.select({ memberId: orders.memberId, orderNo: orders.orderNo }).from(orders).where(eq(orders.id, orderId)).limit(1)
    );
    if (o) await notifyMemberUser(gymId, o.memberId, { title: "Store order rejected", body: `${o.orderNo}: ${why}`, url: "/member/store" });
  } catch {
    /* best-effort */
  }
}

/** Admin: record a payment collected outside the app (cash at counter / partial). */
export async function recordOrderPayment(
  gymId: string,
  actorUserId: string,
  orderId: string,
  input: { amount: number; mode?: string; note?: string | null }
): Promise<{ amountPaid: number; paymentStatus: string }> {
  const amount = round2(Number(input.amount));
  if (!(amount > 0)) throw new StoreError("INVALID_AMOUNT", "Enter a valid amount", 422);
  return withTenant(gymId, async (tx) => {
    const o = await lockOrder(tx, gymId, orderId);
    if (["completed", "cancelled", "rejected"].includes(o.status)) {
      throw new StoreError("INVALID_STATE", "This order is already closed", 409);
    }
    if (o.status === "confirmed" || o.status === "ready_for_pickup") {
      throw new StoreError("INVALID_STATE", "Order already confirmed - collect the remaining amount on the sale", 409);
    }
    const paid = round2(toNum(o.amountPaid) + amount);
    if (paid > toNum(o.total) + 0.005) {
      throw new StoreError("OVERPAYMENT", `Order total is ₹${toNum(o.total)} - this amount exceeds it`, 422);
    }
    const paymentStatus = paid >= toNum(o.total) - 0.005 ? "verified" : "partial";
    await tx.insert(orderPayments).values({
      gymId,
      orderId,
      amount: money0(amount),
      utr: null,
      paidAt: new Date(),
      proofUrl: null,
      proofType: "counter",
      status: "verified",
      note: input.note?.trim() || `Collected at counter (${input.mode ?? "cash"})`,
      verifiedBy: actorUserId,
      verifiedAt: new Date(),
    });
    await tx
      .update(orders)
      .set({
        amountPaid: money0(paid),
        paymentStatus,
        status: o.status === "payment_pending" || o.status === "need_correction" ? "payment_submitted" : o.status,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));
    await addHistory(tx, gymId, orderId, "payment_submitted", actorUserId, `Counter payment ₹${amount} (${input.mode ?? "cash"})`);
    return { amountPaid: paid, paymentStatus };
  });
}

/** Admin: edit one order line's qty (0 removes the line) before confirmation. */
export async function updateOrderItemQty(
  gymId: string,
  actorUserId: string,
  orderId: string,
  itemId: string,
  newQty: number
): Promise<void> {
  const qty = Math.floor(Number(newQty));
  if (!Number.isFinite(qty) || qty < 0) throw new StoreError("INVALID_QTY", "Enter a valid quantity", 422);
  await withTenant(gymId, async (tx) => {
    const o = await lockOrder(tx, gymId, orderId);
    if (!["payment_pending", "need_correction", "payment_submitted"].includes(o.status)) {
      throw new StoreError("INVALID_STATE", "Order is already confirmed - edit the sale instead", 409);
    }
    const [item] = await tx
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.id, itemId), eq(orderItems.orderId, orderId), eq(orderItems.gymId, gymId)))
      .limit(1);
    if (!item) throw new StoreError("NOT_FOUND", "Order item not found", 404);
    const oldQty = toNum(item.qty);
    if (qty === oldQty) return;

    // Stock check when qty increases (excluding other orders' reservations).
    if (qty > oldQty) {
      const [p] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, item.productId), eq(products.gymId, gymId)))
        .limit(1)
        .for("update");
      if (!p) throw new StoreError("PRODUCT_NOT_FOUND", "Product not found", 404);
      const [resRow] = await tx
        .select({ reserved: sql<number>`coalesce(sum(${stockReservations.qty}), 0)::numeric` })
        .from(stockReservations)
        .where(
          and(
            eq(stockReservations.gymId, gymId),
            eq(stockReservations.productId, item.productId),
            item.variantId ? eq(stockReservations.variantId, item.variantId) : isNull(stockReservations.variantId),
            eq(stockReservations.released, false),
            eq(stockReservations.consumed, false),
            sql`${stockReservations.orderId} <> ${orderId}`
          )
        );
      const othersReserved = Number(resRow?.reserved ?? 0);
      // Product-level stock (aggregate) - variant-level batches are checked FEFO at confirmation.
      const stock = toNum(p.stock);
      if (qty > stock - othersReserved + 0.0005) {
        throw new StoreError("OUT_OF_STOCK", "Not enough stock available for this quantity", 409);
      }
    }

    if (qty === 0) {
      await tx.delete(orderItems).where(eq(orderItems.id, itemId));
    } else {
      const ratio = oldQty > 0 ? qty / oldQty : 1;
      await tx
        .update(orderItems)
        .set({ qty: qty3(qty), tax: money(round2(toNum(item.tax) * ratio)), lineTotal: money(round2(toNum(item.lineTotal) * ratio)) })
        .where(eq(orderItems.id, itemId));
    }
    // Sync the reservation with the line qty (same product+variant rows).
    const [sumRow] = await tx
      .select({ total: sql<number>`coalesce(sum(${orderItems.qty}), 0)::numeric` })
      .from(orderItems)
      .where(and(eq(orderItems.orderId, orderId), eq(orderItems.gymId, gymId), eq(orderItems.productId, item.productId), item.variantId ? eq(orderItems.variantId, item.variantId) : isNull(orderItems.variantId)));
    const lineTotalQty = Number(sumRow?.total ?? 0);
    if (lineTotalQty <= 0) {
      await tx
        .update(stockReservations)
        .set({ released: true })
        .where(and(eq(stockReservations.orderId, orderId), eq(stockReservations.productId, item.productId), item.variantId ? eq(stockReservations.variantId, item.variantId) : isNull(stockReservations.variantId), eq(stockReservations.released, false)));
    } else {
      await tx
        .update(stockReservations)
        .set({ qty: qty3(lineTotalQty) })
        .where(and(eq(stockReservations.orderId, orderId), eq(stockReservations.productId, item.productId), item.variantId ? eq(stockReservations.variantId, item.variantId) : isNull(stockReservations.variantId), eq(stockReservations.released, false)));
    }

    // Recompute order totals.
    const lines = await tx.select().from(orderItems).where(and(eq(orderItems.orderId, orderId), eq(orderItems.gymId, gymId)));
    const settings = await getStoreSettings(gymId, tx);
    const lineTotalSum = round2(lines.reduce((s, l) => s + toNum(l.lineTotal), 0));
    const taxSum = round2(lines.reduce((s, l) => s + toNum(l.tax), 0));
    const subtotalSum = round2(lineTotalSum - taxSum);
    const discount = toNum(o.discount);
    const payable = round2(Math.max(0, lineTotalSum - discount));
    const total = settings.roundOff ? Math.round(payable) : payable;
    if (!lines.length) throw new StoreError("EMPTY_ORDER", "Order has no items left - cancel it instead", 422);
    await tx
      .update(orders)
      .set({ subtotal: money0(subtotalSum), tax: money0(taxSum), total: money0(total), updatedAt: new Date() })
      .where(eq(orders.id, orderId));
    await addHistory(tx, gymId, orderId, o.status, actorUserId, `Item qty changed to ${qty}`);
  });
}

export async function requestOrderCorrection(  gymId: string,
  actorUserId: string,
  orderId: string,
  note: string
): Promise<void> {
  const msg = note?.trim() || "Screenshot is not clear, please upload again";
  await withTenant(gymId, async (tx) => {
    const o = await lockOrder(tx, gymId, orderId);
    if (o.status !== "payment_submitted") throw new StoreError("INVALID_STATE", "Correction only submitted payment par", 409);
    // Reject the old proof so the member can submit a new UTR/proof.
    await tx
      .update(orderPayments)
      .set({ status: "rejected", verifiedBy: actorUserId, verifiedAt: new Date() })
      .where(and(eq(orderPayments.orderId, orderId), eq(orderPayments.status, "submitted")));
    await tx
      .update(orders)
      .set({ status: "need_correction", paymentStatus: "rejected", rejectionReason: msg, updatedAt: new Date() })
      .where(eq(orders.id, orderId));
    await addHistory(tx, gymId, orderId, "need_correction", actorUserId, msg);
  });
  try {
    const { notifyMemberUser } = await import("@/lib/os/notifications");
    const [o] = await withTenant(gymId, (tx) =>
      tx.select({ memberId: orders.memberId, orderNo: orders.orderNo }).from(orders).where(eq(orders.id, orderId)).limit(1)
    );
    if (o) await notifyMemberUser(gymId, o.memberId, { title: "Store order: correction needed", body: `${o.orderNo}: ${msg}`, url: "/member/store" });
  } catch {
    /* best-effort */
  }
}

export async function markOrderReady(gymId: string, actorUserId: string, orderId: string): Promise<void> {
  const memberId = await withTenant(gymId, async (tx) => {
    const o = await lockOrder(tx, gymId, orderId);
    if (o.status !== "confirmed") throw new StoreError("INVALID_STATE", "Only a confirmed order can be marked ready", 409);
    await tx.update(orders).set({ status: "ready_for_pickup", readyAt: new Date(), updatedAt: new Date() }).where(eq(orders.id, orderId));
    await addHistory(tx, gymId, orderId, "ready_for_pickup", actorUserId, "Ready for pickup");
    return o.memberId;
  });
  try {
    const { notifyMemberUser } = await import("@/lib/os/notifications");
    await notifyMemberUser(gymId, memberId, { title: "Store order ready", body: "Your order is ready for pickup.", url: "/member/store" });
  } catch {
    /* best-effort */
  }
}

export async function completeOrder(gymId: string, actorUserId: string, orderId: string, code: string): Promise<void> {
  const memberId = await withTenant(gymId, async (tx) => {
    const o = await lockOrder(tx, gymId, orderId);
    if (o.status !== "ready_for_pickup" && o.status !== "confirmed") {
      throw new StoreError("INVALID_STATE", "This order is not ready for handover", 409);
    }
    if (!o.pickupCode || o.pickupCode !== code.trim()) {
      throw new StoreError("INVALID_PICKUP_CODE", "Pickup code is incorrect", 422);
    }
    await tx.update(orders).set({ status: "completed", completedAt: new Date(), updatedAt: new Date() }).where(eq(orders.id, orderId));
    await addHistory(tx, gymId, orderId, "completed", actorUserId, "Handed over - pickup code verified");
    return o.memberId;
  });
  try {
    const { notifyMemberUser } = await import("@/lib/os/notifications");
    await notifyMemberUser(gymId, memberId, { title: "Store order completed", body: "Order handover is done. Thank you!", url: "/member/store" });
  } catch {
    /* best-effort */
  }
}

export async function cancelOrderByAdmin(
  gymId: string,
  actorUserId: string,
  orderId: string,
  reason: string
): Promise<void> {
  const why = reason?.trim();
  if (!why) throw new StoreError("REASON_REQUIRED", "Cancel reason is required", 422);
  const saleId = await withTenant(gymId, async (tx) => {
    const o = await lockOrder(tx, gymId, orderId);
    if (["completed", "cancelled", "rejected"].includes(o.status)) {
      throw new StoreError("INVALID_STATE", "Ye order already closed is", 409);
    }
    if (o.status === "confirmed" || o.status === "ready_for_pickup") {
      if (!o.saleId) throw new StoreError("INVALID_STATE", "Linked sale not found", 409);
      return o.saleId;
    }
    await releaseReservations(tx, gymId, orderId);
    await tx
      .update(orders)
      .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date(), rejectionReason: why })
      .where(eq(orders.id, orderId));
    await addHistory(tx, gymId, orderId, "cancelled", actorUserId, why);
    return null;
  });
  if (saleId) {
    await cancelSale(gymId, { userId: actorUserId, role: "owner", discountLimit: 100 }, saleId, { reason: why });
    await withTenant(gymId, async (tx) => {
      await tx
        .update(orders)
        .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date(), rejectionReason: why })
        .where(eq(orders.id, orderId));
      await addHistory(tx, gymId, orderId, "cancelled", actorUserId, `Sale cancelled: ${why}`);
    });
  }
}

/* ------------------------------------------------------------------ */
/* Online gateway (Razorpay) - same pattern as membership payment      */
/* ------------------------------------------------------------------ */

export async function createOrderGatewayIntent(
  gymId: string,
  memberId: string,
  orderId: string
): Promise<{ orderId: string; amount: number; currency: string; key: string; orderNo: string }> {
  const [o] = await withTenant(gymId, (tx) =>
    tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.gymId, gymId), eq(orders.memberId, memberId)))
      .limit(1)
  );
  if (!o) throw new StoreError("NOT_FOUND", "Order not found", 404);
  if (o.status !== "payment_pending" && o.status !== "need_correction") {
    throw new StoreError("INVALID_STATE", "This order cannot be paid online right now", 409);
  }
  const amount = round2(toNum(o.total) - toNum(o.amountPaid));
  if (!(amount > 0)) throw new StoreError("INVALID_AMOUNT", "Nothing to pay for this order", 422);
  const rz = await createRazorpayOrder({
    invoiceId: orderId,
    amount,
    memberId,
    gymId,
    receipt: o.orderNo,
    notes: { gymId, memberId, orderId, source: "member_store_order" },
  });
  if ("error" in rz) throw new StoreError("GATEWAY_ERROR", rz.error, 502);
  return { ...rz, orderNo: o.orderNo };
}

export async function verifyOrderGatewayPayment(
  gymId: string,
  memberId: string,
  input: { orderId: string; razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string }
): Promise<void> {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) throw new StoreError("GATEWAY_ERROR", "Razorpay is not configured", 503);
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${input.razorpayOrderId}|${input.razorpayPaymentId}`)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(input.razorpaySignature ?? "");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new StoreError("INVALID_SIGNATURE", "Payment signature is invalid", 400);
  }

  // Bind the credited amount to what Razorpay actually charged: a valid
  // signature for a tiny order must never settle a large store order.
  const chargedPaise = await fetchRazorpayOrderAmountPaise(input.razorpayOrderId);
  if (chargedPaise == null) {
    throw new StoreError("GATEWAY_ERROR", "Could not verify payment amount with the provider", 502);
  }

  await withTenant(gymId, async (tx) => {
    const o = await lockOrder(tx, gymId, input.orderId);
    if (o.memberId !== memberId) throw new StoreError("NOT_FOUND", "Order not found", 404);
    if (!["payment_pending", "need_correction", "payment_submitted"].includes(o.status)) {
      throw new StoreError("INVALID_STATE", "Order is already processed", 409);
    }
    // Idempotent: never record the same gateway payment twice.
    const [existing] = await tx
      .select({ id: orderPayments.id })
      .from(orderPayments)
      .where(and(eq(orderPayments.gymId, gymId), eq(orderPayments.utr, input.razorpayPaymentId)))
      .limit(1);
    if (existing) return;
    const payable = round2(toNum(o.total) - toNum(o.amountPaid));
    const charged = round2(Math.min(chargedPaise / 100, Math.max(0, payable)));
    if (charged <= 0.01) {
      throw new StoreError("INVALID_AMOUNT", "Payment amount does not match the order balance", 422);
    }
    await tx.insert(orderPayments).values({
      gymId,
      orderId: input.orderId,
      amount: money0(charged),
      utr: input.razorpayPaymentId,
      paidAt: new Date(),
      proofUrl: null,
      proofType: "gateway",
      status: "verified",
      note: `Razorpay order ${input.razorpayOrderId}`,
      verifiedAt: new Date(),
    });
    const newPaid = round2(toNum(o.amountPaid) + charged);
    const fullyPaid = newPaid >= toNum(o.total) - 0.005;
    await tx
      .update(orders)
      .set({
        status: "payment_submitted",
        paymentStatus: fullyPaid ? "verified" : "partial",
        amountPaid: money0(newPaid),
        updatedAt: new Date(),
      })
      .where(eq(orders.id, input.orderId));
    await addHistory(
      tx,
      gymId,
      input.orderId,
      "payment_submitted",
      null,
      `Online payment received (Razorpay ${input.razorpayPaymentId}, ₹${charged})`
    );
  });
}

/* ------------------------------------------------------------------ */
/* Member invoice PDF                                                  */
/* ------------------------------------------------------------------ */

export async function memberOrderInvoiceData(gymId: string, memberId: string, orderId: string) {
  const [row] = await withTenant(gymId, (tx) =>
    tx
      .select({ saleId: orders.saleId, orderNo: orders.orderNo })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.gymId, gymId), eq(orders.memberId, memberId)))
      .limit(1)
  );
  if (!row?.saleId) throw new StoreError("NO_INVOICE", "Invoice now could not be generated", 404);
  return row;
}
