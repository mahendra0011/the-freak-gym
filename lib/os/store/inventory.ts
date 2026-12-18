import { and, asc, desc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { withTenant } from "@/lib/db/client";
import {
  productVariants,
  products,
  stockAdjustmentItems,
  stockAdjustments,
  stockBatches,
  stockCountItems,
  stockCounts,
  stockMovements,
} from "@/lib/db/schema";
import { todayIST } from "@/lib/os/membership";
import { audit, getStoreSettings, money, nextDocNo, qty3, StoreError, toNum } from "./core";

export type StockBatchRow = {
  id: string;
  productId: string;
  productName: string;
  variantId: string | null;
  variantName: string | null;
  batchNo: string | null;
  expiryDate: string | null;
  qtyIn: number;
  qtyAvailable: number;
  costPrice: number;
  mrp: number | null;
  createdAt: string;
};

export type MovementRow = {
  id: string;
  productId: string;
  productName: string;
  type: string;
  qtyIn: number;
  qtyOut: number;
  balanceAfter: number;
  unitCost: number | null;
  referenceType: string | null;
  referenceId: string | null;
  reason: string | null;
  note: string | null;
  createdAt: string;
};

export type StockChange = {
  productId: string;
  variantId?: string | null;
  batchId?: string | null;
  /** positive = stock in, negative = stock out */
  qtyChange: number;
  type: "opening" | "purchase" | "sale" | "sale_return" | "purchase_return" | "adjustment" | "count";
  reason?: string | null;
  note?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  unitCost?: number | null;
  batchNo?: string | null;
  expiryDate?: string | null;
  mrp?: number | null;
};

/**
 * Apply a stock change inside the caller's transaction.
 * Negative changes consume FEFO lots (or one specific lot when batchId is given);
 * positive changes create / top-up a lot. Updates products.stock (and variant
 * stock) and writes append-only stock_movements.
 * Returns allocated lot chunks (batchId, qty, unitCost).
 */
export async function applyStockChange(
  tx: Db,
  gymId: string,
  actorId: string | null,
  change: StockChange
): Promise<{ batchId: string | null; qty: number; unitCost: number }[]> {
  if (!Number.isFinite(change.qtyChange) || change.qtyChange === 0) return [];
  const variantId = change.variantId || null;

  // Lock parent product (+ variant) to serialise stock mutations.
  const [product] = await tx
    .select()
    .from(products)
    .where(and(eq(products.id, change.productId), eq(products.gymId, gymId), isNull(products.deletedAt)))
    .limit(1)
    .for("update");
  if (!product) throw new StoreError("PRODUCT_NOT_FOUND", "Product not found", 404);

  const variants = await tx
    .select()
    .from(productVariants)
    .where(and(eq(productVariants.productId, product.id), eq(productVariants.gymId, gymId), isNull(productVariants.deletedAt)));
  const hasVariants = variants.length > 0;
  let variant: typeof variants[number] | null = null;
  if (variantId) {
    variant = variants.find((v) => v.id === variantId) ?? null;
    if (!variant) throw new StoreError("VARIANT_NOT_FOUND", "Product variant not found", 404);
  } else if (hasVariants) {
    throw new StoreError("VARIANT_REQUIRED", `"${product.name}" for variant select`, 422);
  }

  const currentStock = toNum(variant ? variant.stock : product.stock);
  const movingOut = change.qtyChange < 0;
  const absQty = Math.abs(change.qtyChange);
  const result: { batchId: string | null; qty: number; unitCost: number }[] = [];

  if (!movingOut) {
    // Stock in: use specified batch or create a new lot.
    const cost = change.unitCost ?? (variant ? toNum(variant.costPrice) : toNum(product.costPrice));
    let batchId = change.batchId ?? null;
    if (!batchId && change.type === "adjustment" && !change.batchNo && !change.expiryDate) {
      // Counter adjustments without batch info top-up the latest non-expired lot if one exists.
      const [lot] = await tx
        .select()
        .from(stockBatches)
        .where(
          and(
            eq(stockBatches.gymId, gymId),
            eq(stockBatches.productId, product.id),
            variantId ? eq(stockBatches.variantId, variantId) : isNull(stockBatches.variantId),
            isNull(stockBatches.expiryDate),
            isNotNull(stockBatches.batchNo)
          )
        )
        .orderBy(desc(stockBatches.createdAt))
        .limit(1);
      void lot;
    }
    if (batchId) {
      const [b] = await tx
        .select()
        .from(stockBatches)
        .where(
          and(
            eq(stockBatches.id, batchId),
            eq(stockBatches.gymId, gymId),
            // Batch isi product/variant ka hona is required - otherwise stock reconcile hi not will be.
            eq(stockBatches.productId, product.id),
            variantId ? eq(stockBatches.variantId, variantId) : isNull(stockBatches.variantId)
          )
        )
        .limit(1)
        .for("update");
      if (!b) throw new StoreError("BATCH_NOT_FOUND", "Stock batch not found", 404);
      await tx
        .update(stockBatches)
        .set({
          qtyIn: qty3(toNum(b.qtyIn) + absQty),
          qtyAvailable: qty3(toNum(b.qtyAvailable) + absQty),
          updatedAt: new Date(),
        })
        .where(eq(stockBatches.id, batchId));
    } else {
      const [nb] = await tx
        .insert(stockBatches)
        .values({
          gymId,
          productId: product.id,
          variantId,
          batchNo: change.batchNo?.trim() || null,
          expiryDate: change.expiryDate || null,
          qtyIn: qty3(absQty),
          qtyAvailable: qty3(absQty),
          costPrice: money(cost),
          mrp: change.mrp != null ? money(change.mrp) : product.mrp,
        })
        .returning({ id: stockBatches.id });
      batchId = nb.id;
    }
    const newStock = currentStock + absQty;
    if (variant) {
      await tx
        .update(productVariants)
        .set({ stock: qty3(newStock), updatedAt: new Date() })
        .where(eq(productVariants.id, variant.id));
      const [agg] = await tx
        .select({ total: sql<string>`coalesce(sum(${productVariants.stock}), 0)` })
        .from(productVariants)
        .where(and(eq(productVariants.productId, product.id), isNull(productVariants.deletedAt)));
      await tx.update(products).set({ stock: qty3(toNum(agg?.total)), updatedAt: new Date() }).where(eq(products.id, product.id));
    } else {
      await tx.update(products).set({ stock: qty3(newStock), updatedAt: new Date() }).where(eq(products.id, product.id));
    }
    await tx.insert(stockMovements).values({
      gymId,
      productId: product.id,
      variantId,
      batchId,
      type: change.type,
      qtyIn: qty3(absQty),
      balanceAfter: qty3(newStock),
      unitCost: money(change.unitCost ?? cost),
      referenceType: change.referenceType ?? change.type,
      referenceId: change.referenceId ?? null,
      reason: change.reason ?? null,
      note: change.note ?? null,
      createdBy: actorId,
    });
    result.push({ batchId, qty: absQty, unitCost: change.unitCost ?? cost });
    return result;
  }

  // Stock out: FEFO (earliest expiry first, no-expiry last), or a single given lot.
  const today = todayIST();
  // Expired lots only FEFO sale/count-out me skip do. Explicit batch (purchase
  // return/cancel) and adjustments (expiry write-off) may also consume expired stock,
  // otherwise expired stock could never leave the system.
  const skipExpired = !change.batchId && change.type !== "adjustment" && change.type !== "purchase_return";
  const lots = await tx
    .select()
    .from(stockBatches)
    .where(
      and(
        eq(stockBatches.gymId, gymId),
        eq(stockBatches.productId, product.id),
        variantId ? eq(stockBatches.variantId, variantId) : isNull(stockBatches.variantId),
        change.batchId ? eq(stockBatches.id, change.batchId) : sql`true`,
        sql`${stockBatches.qtyAvailable} > 0`
      )
    )
    .orderBy(sql`${stockBatches.expiryDate} asc nulls last`, asc(stockBatches.createdAt))
    .for("update");

  let sellable = 0;
  for (const l of lots) {
    const exp = l.expiryDate;
    if (skipExpired && exp && exp < today) continue;
    sellable += toNum(l.qtyAvailable);
  }

  // Auto-create a default lot when the product has live stock but no lots yet
  // (legacy products created before the batch model).
  if (sellable < absQty && !change.batchId) {
    const liveLots = await tx
      .select({ c: sql<string>`count(*)` })
      .from(stockBatches)
      .where(
        and(
          eq(stockBatches.gymId, gymId),
          eq(stockBatches.productId, product.id),
          variantId ? eq(stockBatches.variantId, variantId) : isNull(stockBatches.variantId)
        )
      );
    if (Number(liveLots[0]?.c ?? 0) === 0 && currentStock > 0) {
      const [nb] = await tx
        .insert(stockBatches)
        .values({
          gymId,
          productId: product.id,
          variantId,
          qtyIn: qty3(currentStock),
          qtyAvailable: qty3(currentStock),
          costPrice: money(toNum(variant ? variant.avgCost || variant.costPrice : product.avgCost || product.costPrice)),
          mrp: variant ? variant.mrp : product.mrp,
        })
        .returning();
      lots.unshift(nb);
      sellable += currentStock;
    }
  }

  if (sellable < absQty && !product.allowNegativeStock) {
    throw new StoreError("INSUFFICIENT_STOCK", `"${product.name}" ka stock kam is (available ${sellable})`, 409, {
      productId: product.id,
      available: sellable,
      required: absQty,
    });
  }

  let remaining = absQty;
  let runningStock = currentStock;
  for (const lot of lots) {
    if (remaining <= 0) break;
    const exp = lot.expiryDate;
    if (skipExpired && exp && exp < today) continue;
    const avail = toNum(lot.qtyAvailable);
    if (avail <= 0) continue;
    const take = Math.min(avail, remaining);
    const cost = toNum(lot.costPrice);
    await tx
      .update(stockBatches)
      .set({ qtyAvailable: qty3(avail - take), updatedAt: new Date() })
      .where(eq(stockBatches.id, lot.id));
    runningStock -= take;
    remaining -= take;
    await tx.insert(stockMovements).values({
      gymId,
      productId: product.id,
      variantId,
      batchId: lot.id,
      type: change.type,
      qtyOut: qty3(take),
      balanceAfter: qty3(runningStock),
      unitCost: money(cost),
      referenceType: change.referenceType ?? change.type,
      referenceId: change.referenceId ?? null,
      reason: change.reason ?? null,
      note: change.note ?? null,
      createdBy: actorId,
    });
    result.push({ batchId: lot.id, qty: take, unitCost: cost });
  }

  if (remaining > 0 && product.allowNegativeStock) {
    // Negative stock allowed: record the shortfall without touching a lot.
    runningStock -= remaining;
    await tx.insert(stockMovements).values({
      gymId,
      productId: product.id,
      variantId,
      batchId: null,
      type: change.type,
      qtyOut: qty3(remaining),
      balanceAfter: qty3(runningStock),
      unitCost: money(toNum(variant ? variant.costPrice : product.costPrice)),
      referenceType: change.referenceType ?? change.type,
      referenceId: change.referenceId ?? null,
      reason: change.reason ?? null,
      note: change.note ?? null,
      createdBy: actorId,
    });
    result.push({ batchId: null, qty: remaining, unitCost: toNum(variant ? variant.costPrice : product.costPrice) });
    remaining = 0;
  }
  if (remaining > 0) {
    throw new StoreError("INSUFFICIENT_STOCK", `"${product.name}" ka stock kam is`, 409);
  }

  const finalStock = currentStock - absQty;
  if (variant) {
    await tx
      .update(productVariants)
      .set({ stock: qty3(finalStock), updatedAt: new Date() })
      .where(eq(productVariants.id, variant.id));
    const [agg] = await tx
      .select({ total: sql<string>`coalesce(sum(${productVariants.stock}), 0)` })
      .from(productVariants)
      .where(and(eq(productVariants.productId, product.id), isNull(productVariants.deletedAt)));
    await tx.update(products).set({ stock: qty3(toNum(agg?.total)), updatedAt: new Date() }).where(eq(products.id, product.id));
  } else {
    await tx.update(products).set({ stock: qty3(finalStock), updatedAt: new Date() }).where(eq(products.id, product.id));
  }
  return result;
}

/* ------------------------------ queries ------------------------------ */

export async function listBatches(
  gymId: string,
  opts: { productId?: string; onlyAvailable?: boolean; expiringInDays?: number; limit?: number } = {}
): Promise<StockBatchRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(stockBatches.gymId, gymId)];
    if (opts.productId) conds.push(eq(stockBatches.productId, opts.productId));
    if (opts.onlyAvailable) conds.push(sql`${stockBatches.qtyAvailable} > 0`);
    if (opts.expiringInDays != null) {
      const to = new Date(Date.now() + opts.expiringInDays * 86400000).toISOString().slice(0, 10);
      conds.push(isNotNull(stockBatches.expiryDate), lte(stockBatches.expiryDate, to));
    }
    const rows = await tx
      .select({
        id: stockBatches.id,
        productId: stockBatches.productId,
        productName: products.name,
        variantId: stockBatches.variantId,
        variantName: productVariants.name,
        batchNo: stockBatches.batchNo,
        expiryDate: stockBatches.expiryDate,
        qtyIn: stockBatches.qtyIn,
        qtyAvailable: stockBatches.qtyAvailable,
        costPrice: stockBatches.costPrice,
        mrp: stockBatches.mrp,
        createdAt: stockBatches.createdAt,
      })
      .from(stockBatches)
      .innerJoin(products, eq(products.id, stockBatches.productId))
      .leftJoin(productVariants, eq(productVariants.id, stockBatches.variantId))
      .where(and(...conds))
      .orderBy(sql`${stockBatches.expiryDate} asc nulls last`, asc(stockBatches.createdAt))
      .limit(opts.limit ?? 500);
    return rows.map((r) => ({
      id: r.id,
      productId: r.productId,
      productName: r.productName,
      variantId: r.variantId,
      variantName: r.variantName,
      batchNo: r.batchNo,
      expiryDate: r.expiryDate,
      qtyIn: toNum(r.qtyIn),
      qtyAvailable: toNum(r.qtyAvailable),
      costPrice: toNum(r.costPrice),
      mrp: r.mrp == null ? null : toNum(r.mrp),
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    }));
  });
}

export async function listMovements(
  gymId: string,
  opts: { productId?: string; type?: string; limit?: number } = {}
): Promise<MovementRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(stockMovements.gymId, gymId)];
    if (opts.productId) conds.push(eq(stockMovements.productId, opts.productId));
    if (opts.type) conds.push(sql`${stockMovements.type}::text = ${opts.type}`);
    const rows = await tx
      .select({
        id: stockMovements.id,
        productId: stockMovements.productId,
        productName: products.name,
        type: stockMovements.type,
        qtyIn: stockMovements.qtyIn,
        qtyOut: stockMovements.qtyOut,
        balanceAfter: stockMovements.balanceAfter,
        unitCost: stockMovements.unitCost,
        referenceType: stockMovements.referenceType,
        referenceId: stockMovements.referenceId,
        reason: stockMovements.reason,
        note: stockMovements.note,
        createdAt: stockMovements.createdAt,
      })
      .from(stockMovements)
      .innerJoin(products, eq(products.id, stockMovements.productId))
      .where(and(...conds))
      .orderBy(desc(stockMovements.createdAt))
      .limit(opts.limit ?? 200);
    return rows.map((r) => ({
      ...r,
      type: String(r.type),
      qtyIn: toNum(r.qtyIn),
      qtyOut: toNum(r.qtyOut),
      balanceAfter: toNum(r.balanceAfter),
      unitCost: r.unitCost == null ? null : toNum(r.unitCost),
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    }));
  });
}

/* --------------------------- stock adjustments --------------------------- */

export type AdjustmentItemInput = {
  productId: string;
  variantId?: string | null;
  batchId?: string | null;
  qtyChange: number;
  note?: string | null;
};

export type AdjustmentRow = {
  id: string;
  adjustmentNo: string;
  reason: string;
  note: string | null;
  status: string;
  approvedAt: string | null;
  createdAt: string;
  itemCount: number;
  totalQty: number;
  items: { id: string; productId: string; productName: string; variantId: string | null; qtyChange: number; note: string | null }[];
};

async function applyAdjustmentItems(
  tx: Db,
  gymId: string,
  actorId: string,
  adjustmentId: string,
  items: { productId: string; variantId: string | null; batchId: string | null; qtyChange: string | number; note: string | null }[],
  reason: string
) {
  for (const it of items) {
    await applyStockChange(tx, gymId, actorId, {
      productId: it.productId,
      variantId: it.variantId,
      batchId: it.batchId,
      qtyChange: toNum(it.qtyChange),
      type: "adjustment",
      reason,
      note: it.note ?? undefined,
      referenceType: "stock_adjustment",
      referenceId: adjustmentId,
    });
  }
}

export type ActorCtx = { userId: string; isOwner: boolean; canApprove?: boolean };

export async function createStockAdjustment(
  gymId: string,
  actor: ActorCtx,
  input: { reason: "damaged" | "expired" | "lost" | "count_mismatch" | "sample" | "other"; note?: string | null; items: AdjustmentItemInput[] }
): Promise<{ id: string; status: "pending" | "approved" }> {
  if (!input.items.length) throw new StoreError("EMPTY", "Kam se kam ek item add", 422);
  for (const it of input.items) {
    if (!it.productId || !Number.isFinite(it.qtyChange) || it.qtyChange === 0) {
      throw new StoreError("INVALID_ITEM", "Every item needs a product and a non-zero qty change", 422);
    }
  }
  return withTenant(gymId, async (tx) => {
    const settings = await getStoreSettings(gymId, tx);
    const totalQty = input.items.reduce((s, i) => s + Math.abs(i.qtyChange), 0);
    const needsApproval = !actor.isOwner && totalQty > settings.largeAdjustmentQty;
    const status: "pending" | "approved" = needsApproval ? "pending" : "approved";
    const adjustmentNo = await nextDocNo(tx, gymId, "stock_adjustment", settings.prefixAdjustment);
    const [adj] = await tx
      .insert(stockAdjustments)
      .values({
        gymId,
        adjustmentNo,
        reason: input.reason,
        note: input.note?.trim() || null,
        status,
        approvedBy: status === "approved" ? actor.userId : null,
        approvedAt: status === "approved" ? new Date() : null,
        createdBy: actor.userId,
      })
      .returning({ id: stockAdjustments.id });
    await tx.insert(stockAdjustmentItems).values(
      input.items.map((it) => ({
        gymId,
        adjustmentId: adj.id,
        productId: it.productId,
        variantId: it.variantId || null,
        batchId: it.batchId || null,
        qtyChange: qty3(it.qtyChange),
        note: it.note?.trim() || null,
      }))
    );
    if (status === "approved") {
      await applyAdjustmentItems(
        tx,
        gymId,
        actor.userId,
        adj.id,
        input.items.map((i) => ({ productId: i.productId, variantId: i.variantId || null, batchId: i.batchId || null, qtyChange: i.qtyChange, note: i.note ?? null })),
        input.reason
      );
    }
    await audit(tx, gymId, actor.userId, "store.stock.adjust", "stock_adjustments", adj.id, null, {
      reason: input.reason,
      status,
      items: input.items,
    });
    return { id: adj.id, status };
  });
}

export async function decideStockAdjustment(
  gymId: string,
  actor: ActorCtx,
  id: string,
  approve: boolean
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [adj] = await tx
      .select()
      .from(stockAdjustments)
      .where(and(eq(stockAdjustments.id, id), eq(stockAdjustments.gymId, gymId), isNull(stockAdjustments.deletedAt)))
      .limit(1)
      .for("update");
    if (!adj) throw new StoreError("NOT_FOUND", "Adjustment not found", 404);
    if (adj.status !== "pending") throw new StoreError("ALREADY_DECIDED", "Ye adjustment already decide has already been done", 409);
    // Maker-checker: whoever created an adjustment cannot approve it (owner exempt).
    if (!actor.isOwner && adj.createdBy === actor.userId) {
      throw new StoreError("SELF_APPROVAL", "You cannot approve an adjustment you created - ask an owner to approve it", 403);
    }
    if (!approve) {
      await tx
        .update(stockAdjustments)
        .set({ status: "rejected", approvedBy: actor.userId, approvedAt: new Date(), updatedAt: new Date() })
        .where(eq(stockAdjustments.id, id));
      await audit(tx, gymId, actor.userId, "store.stock.adjust.reject", "stock_adjustments", id);
      return;
    }
    const items = await tx
      .select()
      .from(stockAdjustmentItems)
      .where(and(eq(stockAdjustmentItems.adjustmentId, id), eq(stockAdjustmentItems.gymId, gymId)));
    await applyAdjustmentItems(tx, gymId, actor.userId, id, items, adj.reason);
    await tx
      .update(stockAdjustments)
      .set({ status: "approved", approvedBy: actor.userId, approvedAt: new Date(), updatedAt: new Date() })
      .where(eq(stockAdjustments.id, id));
    await audit(tx, gymId, actor.userId, "store.stock.adjust.approve", "stock_adjustments", id);
  });
}

export async function listAdjustments(gymId: string, limit = 60): Promise<AdjustmentRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(stockAdjustments)
      .where(and(eq(stockAdjustments.gymId, gymId), isNull(stockAdjustments.deletedAt)))
      .orderBy(desc(stockAdjustments.createdAt))
      .limit(limit);
    const ids = rows.map((r) => r.id);
    const items = ids.length
      ? await tx
          .select({
            id: stockAdjustmentItems.id,
            adjustmentId: stockAdjustmentItems.adjustmentId,
            productId: stockAdjustmentItems.productId,
            productName: products.name,
            variantId: stockAdjustmentItems.variantId,
            qtyChange: stockAdjustmentItems.qtyChange,
            note: stockAdjustmentItems.note,
          })
          .from(stockAdjustmentItems)
          .innerJoin(products, eq(products.id, stockAdjustmentItems.productId))
          .where(and(eq(stockAdjustmentItems.gymId, gymId), sql`${stockAdjustmentItems.adjustmentId} in ${ids}`))
      : [];
    return rows.map((r) => {
      const mine = items.filter((i) => i.adjustmentId === r.id);
      return {
        id: r.id,
        adjustmentNo: r.adjustmentNo,
        reason: r.reason,
        note: r.note,
        status: r.status,
        approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        itemCount: mine.length,
        totalQty: mine.reduce((s, i) => s + toNum(i.qtyChange), 0),
        items: mine.map((i) => ({
          id: i.id,
          productId: i.productId,
          productName: i.productName,
          variantId: i.variantId,
          qtyChange: toNum(i.qtyChange),
          note: i.note,
        })),
      };
    });
  });
}

/* ------------------------------ stock counts ------------------------------ */

export type StockCountRow = {
  id: string;
  countNo: string;
  status: string;
  note: string | null;
  createdAt: string;
  approvedAt: string | null;
  adjustmentId: string | null;
  items: {
    id: string;
    productId: string;
    productName: string;
    variantId: string | null;
    systemQty: number;
    countedQty: number | null;
    difference: number;
  }[];
};

export async function createStockCount(
  gymId: string,
  actor: ActorCtx,
  input: { note?: string | null; items: { productId: string; variantId?: string | null; countedQty: number }[] }
): Promise<{ id: string }> {
  if (!input.items.length) throw new StoreError("EMPTY", "Count for kam se kam ek item is required", 422);
  return withTenant(gymId, async (tx) => {
    const settings = await getStoreSettings(gymId, tx);
    const countNo = await nextDocNo(tx, gymId, "stock_count", settings.prefixCount);
    const [count] = await tx
      .insert(stockCounts)
      .values({
        gymId,
        countNo,
        status: "review",
        note: input.note?.trim() || null,
        startedBy: actor.userId,
      })
      .returning({ id: stockCounts.id });

    for (const it of input.items) {
      const [p] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, it.productId), eq(products.gymId, gymId), isNull(products.deletedAt)))
        .limit(1);
      if (!p) throw new StoreError("PRODUCT_NOT_FOUND", "Product not found", 404);
      let systemQty = toNum(p.stock);
      if (it.variantId) {
        const [v] = await tx
          .select()
          .from(productVariants)
          .where(and(eq(productVariants.id, it.variantId), eq(productVariants.gymId, gymId)))
          .limit(1);
        if (!v) throw new StoreError("VARIANT_NOT_FOUND", "Variant not found", 404);
        systemQty = toNum(v.stock);
      }
      await tx.insert(stockCountItems).values({
        gymId,
        countId: count.id,
        productId: it.productId,
        variantId: it.variantId || null,
        systemQty: qty3(systemQty),
        countedQty: qty3(Math.max(0, it.countedQty ?? 0)),
      });
    }
    await audit(tx, gymId, actor.userId, "store.stock.count.create", "stock_counts", count.id, null, { countNo });
    return { id: count.id };
  });
}

export async function decideStockCount(
  gymId: string,
  actor: ActorCtx,
  id: string,
  approve: boolean
): Promise<{ adjustmentId: string | null }> {
  return withTenant(gymId, async (tx) => {
    const [count] = await tx
      .select()
      .from(stockCounts)
      .where(and(eq(stockCounts.id, id), eq(stockCounts.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!count) throw new StoreError("NOT_FOUND", "Stock count not found", 404);
    if (count.status !== "review" && count.status !== "counting") {
      throw new StoreError("ALREADY_DECIDED", "Ye count already decide has already been done", 409);
    }
    // Maker-checker: jisne count start kiya wo khud approve na kar sake (owner exempt).
    if (!actor.isOwner && count.startedBy === actor.userId) {
      throw new StoreError("SELF_APPROVAL", "You cannot approve a stock count you started - ask an owner to approve it", 403);
    }
    if (!approve) {
      await tx.update(stockCounts).set({ status: "cancelled", updatedAt: new Date() }).where(eq(stockCounts.id, id));
      await audit(tx, gymId, actor.userId, "store.stock.count.cancel", "stock_counts", id);
      return { adjustmentId: null };
    }
    const items = await tx
      .select()
      .from(stockCountItems)
      .where(and(eq(stockCountItems.countId, id), eq(stockCountItems.gymId, gymId)));
    const diffs = items
      .map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        qtyChange: toNum(i.countedQty) - toNum(i.systemQty),
        note: "Physical count variance",
      }))
      .filter((d) => Math.abs(d.qtyChange) > 1e-9);
    const settings = await getStoreSettings(gymId, tx);
    const adjustmentNo = await nextDocNo(tx, gymId, "stock_adjustment", settings.prefixAdjustment);
    const [adj] = await tx
      .insert(stockAdjustments)
      .values({
        gymId,
        adjustmentNo,
        reason: "count_mismatch",
        note: `Auto adjustment from count ${count.countNo}`,
        status: "approved",
        approvedBy: actor.userId,
        approvedAt: new Date(),
        createdBy: actor.userId,
      })
      .returning({ id: stockAdjustments.id });
    if (diffs.length) {
      await tx.insert(stockAdjustmentItems).values(
        diffs.map((d) => ({
          gymId,
          adjustmentId: adj.id,
          productId: d.productId,
          variantId: d.variantId,
          qtyChange: qty3(d.qtyChange),
          note: d.note,
        }))
      );
      await applyAdjustmentItems(
        tx,
        gymId,
        actor.userId,
        adj.id,
        diffs.map((d) => ({ ...d, batchId: null })),
        "count_mismatch"
      );
    }
    await tx
      .update(stockCounts)
      .set({
        status: "approved",
        approvedBy: actor.userId,
        approvedAt: new Date(),
        adjustmentId: adj.id,
        updatedAt: new Date(),
      })
      .where(eq(stockCounts.id, id));
    await audit(tx, gymId, actor.userId, "store.stock.count.approve", "stock_counts", id, null, {
      adjustmentId: adj.id,
      diffs: diffs.length,
    });
    return { adjustmentId: adj.id };
  });
}

export async function listStockCounts(gymId: string, limit = 40): Promise<StockCountRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(stockCounts)
      .where(eq(stockCounts.gymId, gymId))
      .orderBy(desc(stockCounts.createdAt))
      .limit(limit);
    const ids = rows.map((r) => r.id);
    const items = ids.length
      ? await tx
          .select({
            id: stockCountItems.id,
            countId: stockCountItems.countId,
            productId: stockCountItems.productId,
            productName: products.name,
            variantId: stockCountItems.variantId,
            systemQty: stockCountItems.systemQty,
            countedQty: stockCountItems.countedQty,
            difference: stockCountItems.difference,
          })
          .from(stockCountItems)
          .innerJoin(products, eq(products.id, stockCountItems.productId))
          .where(and(eq(stockCountItems.gymId, gymId), sql`${stockCountItems.countId} in ${ids}`))
      : [];
    return rows.map((r) => ({
      id: r.id,
      countNo: r.countNo,
      status: r.status,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
      adjustmentId: r.adjustmentId,
      items: items
        .filter((i) => i.countId === r.id)
        .map((i) => ({
          id: i.id,
          productId: i.productId,
          productName: i.productName,
          variantId: i.variantId,
          systemQty: toNum(i.systemQty),
          countedQty: i.countedQty == null ? null : toNum(i.countedQty),
          difference: toNum(i.difference),
        })),
    }));
  });
}

/** Expiring lots (optionally within N days) — used by dashboard + expiry report. */
export async function expiringBatches(gymId: string, days = 90) {
  const d = Math.max(0, days);
  return withTenant(gymId, async (tx) => {
    const cutoff = new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
    const today = todayIST();
    const rows = await tx
      .select({
        id: stockBatches.id,
        productId: stockBatches.productId,
        productName: products.name,
        batchNo: stockBatches.batchNo,
        expiryDate: stockBatches.expiryDate,
        qtyAvailable: stockBatches.qtyAvailable,
        costPrice: stockBatches.costPrice,
      })
      .from(stockBatches)
      .innerJoin(products, eq(products.id, stockBatches.productId))
      .where(
        and(
          eq(stockBatches.gymId, gymId),
          sql`${stockBatches.qtyAvailable} > 0`,
          isNotNull(stockBatches.expiryDate),
          lte(stockBatches.expiryDate, cutoff)
        )
      )
      .orderBy(asc(stockBatches.expiryDate));
    return rows.map((r) => ({
      ...r,
      expiryDate: r.expiryDate as string,
      qtyAvailable: toNum(r.qtyAvailable),
      costPrice: toNum(r.costPrice),
      value: Math.round(toNum(r.qtyAvailable) * toNum(r.costPrice) * 100) / 100,
      expired: (r.expiryDate as string) < today,
      daysLeft: Math.ceil((new Date(r.expiryDate as string).getTime() - new Date(today).getTime()) / 86400000),
    }));
  });
}

void gte;
