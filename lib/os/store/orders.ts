import crypto from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { members, products, storeSettings, users } from "@/lib/db/schema";
import { checkout } from "./pos";
import { nextDocNo, StoreError, toNum } from "./core";

export type MemberOrderStatus =
  | "pending_approval"
  | "need_correction"
  | "confirmed"
  | "ready_for_pickup"
  | "completed"
  | "rejected";

export type MemberOrder = {
  id: string;
  orderNo: string;
  gymId: string;
  memberId: string;
  memberName: string;
  memberPhone: string | null;
  productId: string;
  productName: string;
  qty: number;
  unitPrice: number;
  totalAmount: number;
  utr: string;
  proofUrl: string;
  notes: string | null;
  status: MemberOrderStatus;
  pickupCode: string | null;
  rejectReason: string | null;
  saleId: string | null;
  invoiceNo: string | null;
  createdAt: string;
  decidedAt: string | null;
};

const KEY_PREFIX = "member_order:";

export async function listMemberOrders(
  gymId: string,
  opts?: { memberId?: string }
): Promise<MemberOrder[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({ value: storeSettings.value })
      .from(storeSettings)
      .where(and(eq(storeSettings.gymId, gymId), like(storeSettings.key, `${KEY_PREFIX}%`)));

    const orders = rows
      .map((r) => r.value as MemberOrder | null)
      .filter((o): o is MemberOrder => Boolean(o && o.id))
      .filter((o) => (!opts?.memberId ? true : o.memberId === opts.memberId))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

    return orders;
  });
}

export async function createMemberOrder(
  gymId: string,
  userId: string,
  input: {
    productId: string;
    qty: number;
    utr: string;
    proofUrl: string;
    notes?: string | null;
  }
): Promise<MemberOrder> {
  const qty = Math.max(1, Math.round(input.qty));
  const utr = input.utr.trim();
  const proofUrl = input.proofUrl.trim();
  if (!utr || utr.length < 4) {
    throw new StoreError("INVALID_UTR", "Valid UTR / Transaction ID required", 422);
  }
  if (!proofUrl) {
    throw new StoreError("PROOF_REQUIRED", "Payment screenshot upload karna zaroori hai", 422);
  }

  return withTenant(gymId, async (tx) => {
    const [m] = await tx
      .select({ id: members.id, name: users.name, phone: users.phone })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(and(eq(members.gymId, gymId), eq(members.userId, userId)))
      .limit(1);
    if (!m) throw new StoreError("MEMBER_NOT_FOUND", "Member profile not found", 404);

    const [p] = await tx
      .select({
        id: products.id,
        name: products.name,
        sellingPrice: products.sellingPrice,
        mrp: products.mrp,
        memberPrice: products.memberPrice,
        stock: products.stock,
        status: products.status,
        showInMemberApp: products.showInMemberApp,
      })
      .from(products)
      .where(and(eq(products.id, input.productId), eq(products.gymId, gymId)))
      .limit(1);
    if (!p || p.status !== "active" || !p.showInMemberApp) {
      throw new StoreError("PRODUCT_NOT_FOUND", "Product available nahi hai", 404);
    }
    if (toNum(p.stock) < qty) {
      throw new StoreError("OUT_OF_STOCK", "Itna stock available nahi hai", 409);
    }

    // Duplicate UTR: same transaction id kisi doosre live order me na ho.
    const existingOrders = await tx
      .select({ value: storeSettings.value })
      .from(storeSettings)
      .where(and(eq(storeSettings.gymId, gymId), like(storeSettings.key, `${KEY_PREFIX}%`)));
    const dupUtr = existingOrders.some((r) => {
      const o = r.value as MemberOrder | null;
      return o?.utr && o.utr.toLowerCase() === utr.toLowerCase() && o.status !== "rejected";
    });
    if (dupUtr) {
      throw new StoreError("DUPLICATE_UTR", "Ye UTR / Transaction ID pehle use ho chuka hai", 409);
    }

    const memberPrice = p.memberPrice != null ? toNum(p.memberPrice) : 0;
    const unitPrice = memberPrice > 0 ? memberPrice : toNum(p.sellingPrice) || toNum(p.mrp);
    const totalAmount = Math.round(unitPrice * qty * 100) / 100;
    const id = crypto.randomUUID();
    // Atomic sequence (same as sale/purchase) - pehle Date.now() slice tha jo
    // har ~16.7 min me repeat hota tha.
    const orderNo = await nextDocNo(tx, gymId, "member_order", "ORD");

    const order: MemberOrder = {
      id,
      orderNo,
      gymId,
      memberId: m.id,
      memberName: m.name,
      memberPhone: m.phone,
      productId: p.id,
      productName: p.name,
      qty,
      unitPrice,
      totalAmount,
      utr,
      proofUrl,
      notes: input.notes?.trim() || null,
      status: "pending_approval",
      pickupCode: null,
      rejectReason: null,
      saleId: null,
      invoiceNo: null,
      createdAt: new Date().toISOString(),
      decidedAt: null,
    };

    await tx.insert(storeSettings).values({
      gymId,
      key: `${KEY_PREFIX}${id}`,
      value: order,
    });

    return order;
  });
}

export async function confirmMemberOrder(
  gymId: string,
  actorUserId: string,
  orderId: string
): Promise<MemberOrder> {
  // Claim under row lock: do concurrent confirms (stale tabs / 2 admins) me se
  // sirf ek hi checkout (stock deduct + sale) kar sake.
  const existing = await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ value: storeSettings.value })
      .from(storeSettings)
      .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)))
      .limit(1)
      .for("update");
    const o = (row?.value as MemberOrder | null) ?? null;
    if (!o) throw new StoreError("NOT_FOUND", "Order not found", 404);
    if (o.status !== "pending_approval" || o.decidedAt) {
      throw new StoreError("ALREADY_DECIDED", "Order pehle hi process ho chuka hai", 409);
    }
    const claimed: MemberOrder = { ...o, decidedAt: new Date().toISOString() };
    await tx
      .update(storeSettings)
      .set({ value: claimed, updatedAt: new Date() })
      .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)));
    return o;
  });

  try {
    const sale = await checkout(
      gymId,
      { userId: actorUserId, role: "owner", discountLimit: 100 },
      {
        customer: { memberId: existing.memberId },
        items: [{ productId: existing.productId, qty: existing.qty }],
        payments: [{ mode: "upi", amount: existing.totalAmount, reference: existing.utr }],
        notes: `Member App Order ${existing.orderNo} · UTR: ${existing.utr}`,
      }
    );

    const pickupCode = String(crypto.randomInt(100000, 1000000));
    const updated: MemberOrder = {
      ...existing,
      status: "confirmed",
      pickupCode,
      saleId: sale.id,
      invoiceNo: sale.invoiceNo,
      decidedAt: new Date().toISOString(),
    };

    await withTenant(gymId, async (tx) => {
      await tx
        .update(storeSettings)
        .set({ value: updated, updatedAt: new Date() })
        .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)));
    });

    return updated;
  } catch (e) {
    // Checkout fail (stock kam, DB error) -> claim wapas pending state me.
    await withTenant(gymId, async (tx) => {
      await tx
        .update(storeSettings)
        .set({ value: existing, updatedAt: new Date() })
        .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)));
    }).catch(() => {});
    throw e;
  }
}

export async function rejectMemberOrder(
  gymId: string,
  orderId: string,
  reason: string
): Promise<MemberOrder> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ value: storeSettings.value })
      .from(storeSettings)
      .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)))
      .limit(1);
    const existing = (row?.value as MemberOrder | null) ?? null;
    if (!existing) throw new StoreError("NOT_FOUND", "Order not found", 404);
    if (existing.status !== "pending_approval") {
      throw new StoreError("ALREADY_DECIDED", "Order pehle hi process ho chuka hai", 409);
    }
    const updated: MemberOrder = {
      ...existing,
      status: "rejected",
      rejectReason: reason.trim() || "Payment verify nahi hua",
      decidedAt: new Date().toISOString(),
    };
    await tx
      .update(storeSettings)
      .set({ value: updated, updatedAt: new Date() })
      .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)));
    return updated;
  });
}

export async function requestOrderCorrection(
  gymId: string,
  orderId: string,
  note: string
): Promise<MemberOrder> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ value: storeSettings.value })
      .from(storeSettings)
      .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)))
      .limit(1);
    const existing = (row?.value as MemberOrder | null) ?? null;
    if (!existing) throw new StoreError("NOT_FOUND", "Order not found", 404);
    const updated: MemberOrder = {
      ...existing,
      status: "need_correction",
      rejectReason: note.trim() || "Screenshot saaf nahi hai, dobara upload karein",
    };
    await tx
      .update(storeSettings)
      .set({ value: updated, updatedAt: new Date() })
      .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)));
    return updated;
  });
}

export async function markOrderReady(gymId: string, orderId: string): Promise<MemberOrder> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ value: storeSettings.value })
      .from(storeSettings)
      .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)))
      .limit(1);
    const existing = (row?.value as MemberOrder | null) ?? null;
    if (!existing) throw new StoreError("NOT_FOUND", "Order not found", 404);
    const updated: MemberOrder = { ...existing, status: "ready_for_pickup" };
    await tx
      .update(storeSettings)
      .set({ value: updated, updatedAt: new Date() })
      .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)));
    return updated;
  });
}

export async function completeOrder(
  gymId: string,
  orderId: string,
  pickupCode: string
): Promise<MemberOrder> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ value: storeSettings.value })
      .from(storeSettings)
      .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)))
      .limit(1);
    const existing = (row?.value as MemberOrder | null) ?? null;
    if (!existing) throw new StoreError("NOT_FOUND", "Order not found", 404);
    if (existing.pickupCode && existing.pickupCode !== pickupCode.trim()) {
      throw new StoreError("INVALID_PICKUP_CODE", "Pickup code galat hai", 422);
    }
    const updated: MemberOrder = { ...existing, status: "completed" };
    await tx
      .update(storeSettings)
      .set({ value: updated, updatedAt: new Date() })
      .where(and(eq(storeSettings.gymId, gymId), eq(storeSettings.key, `${KEY_PREFIX}${orderId}`)));
    return updated;
  });
}
