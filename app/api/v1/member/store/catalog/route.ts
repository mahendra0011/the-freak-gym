import { NextResponse } from "next/server";
import { and, asc, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import {
  members,
  productNotifyRequests,
  productReviews,
  productVariants,
  products,
  sales,
  stockReservations,
  storeBrands,
  storeCategories,
  storeCustomers,
  storeLoyaltyLedger,
  subscriptions,
  wishlist,
} from "@/lib/db/schema";
import { getStoreSettings, toNum } from "@/lib/os/store/core";
import { notifyBackInStock } from "@/lib/os/store/member-extras";
import { todayIST } from "@/lib/os/membership";

/**
 * GET /api/v1/member/store/catalog?q=&categoryId=&brandId=&sort=&limit=
 * Member-facing store catalog. Costs are never selected; stock shown is
 * available stock (physical minus active reservations). Wishlist / notify-me
 * flags and review averages are included for the signed-in member.
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ code: "UNAUTHORIZED", message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }
  const gymId = user.gymId;
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim();
  const categoryId = sp.get("categoryId");
  const brandId = sp.get("brandId");
  const sort = sp.get("sort") ?? "name";
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit") ?? 50) || 50));
  try {
    const data = await withTenant(gymId, async (tx) => {
      const conds = [
        eq(products.gymId, gymId),
        isNull(products.deletedAt),
        eq(products.status, "active"),
        eq(products.showInMemberApp, true),
      ];
      if (q) conds.push(or(ilike(products.name, `%${q}%`), ilike(products.sku, `%${q}%`))!);
      if (categoryId) conds.push(eq(products.categoryId, categoryId));
      if (brandId) conds.push(eq(products.brandId, brandId));
      const rows = await tx
        .select({
          id: products.id,
          name: products.name,
          description: products.description,
          unit: products.unit,
          mrp: products.mrp,
          sellingPrice: products.sellingPrice,
          memberPrice: products.memberPrice,
          gstPercent: products.gstPercent,
          stock: products.stock,
          isFreeWithPlan: products.isFreeWithPlan,
          categoryName: storeCategories.name,
          brandName: storeBrands.name,
        })
        .from(products)
        .leftJoin(storeCategories, eq(storeCategories.id, products.categoryId))
        .leftJoin(storeBrands, eq(storeBrands.id, products.brandId))
        .where(and(...conds))
        .orderBy(
          sort === "price_asc"
            ? asc(products.sellingPrice)
            : sort === "price_desc"
              ? desc(products.sellingPrice)
              : sort === "new"
                ? desc(products.createdAt)
                : asc(products.name)
        )
        .limit(limit);

      const ids = rows.map((r) => r.id);
      const variantRows = ids.length
        ? await tx
            .select({
              id: productVariants.id,
              productId: productVariants.productId,
              name: productVariants.name,
              price: productVariants.price,
              mrp: productVariants.mrp,
              stock: productVariants.stock,
            })
            .from(productVariants)
            .where(and(eq(productVariants.gymId, gymId), inArray(productVariants.productId, ids), isNull(productVariants.deletedAt), eq(productVariants.isActive, true)))
            .orderBy(asc(productVariants.name))
        : [];
      const reservedRows = ids.length
        ? await tx
            .select({ productId: stockReservations.productId, variantId: stockReservations.variantId, qty: stockReservations.qty })
            .from(stockReservations)
            .where(
              and(
                eq(stockReservations.gymId, gymId),
                inArray(stockReservations.productId, ids),
                eq(stockReservations.released, false),
                eq(stockReservations.consumed, false)
              )
            )
        : [];
      const reserved = new Map<string, number>();
      for (const r of reservedRows) {
        const key = `${r.productId}:${r.variantId ?? ""}`;
        reserved.set(key, (reserved.get(key) ?? 0) + toNum(r.qty));
      }

      const [mem] = await tx
        .select({ id: members.id })
        .from(members)
        .where(and(eq(members.gymId, gymId), eq(members.userId, user.id), isNull(members.deletedAt)))
        .limit(1);
      let hasActivePlan = false;
      if (mem) {
        const [planRow] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.memberId, mem.id),
              eq(subscriptions.status, "active"),
              sql`${subscriptions.end} >= ${todayIST()}`
            )
          );
        hasActivePlan = Number(planRow?.n ?? 0) > 0;
      }
      const wishIds = mem
        ? (await tx.select({ productId: wishlist.productId }).from(wishlist).where(and(eq(wishlist.gymId, gymId), eq(wishlist.memberId, mem.id)))).map((r) => r.productId)
        : [];
      const notifyIds = mem
        ? (
            await tx
              .select({ productId: productNotifyRequests.productId })
              .from(productNotifyRequests)
              .where(
                and(
                  eq(productNotifyRequests.gymId, gymId),
                  eq(productNotifyRequests.memberId, mem.id),
                  isNull(productNotifyRequests.notifiedAt)
                )
              )
          ).map((r) => r.productId)
        : [];
      const ratingRows = ids.length
        ? await tx
            .select({
              productId: productReviews.productId,
              avg: sql<number>`avg(${productReviews.rating})::float8`,
              count: sql<number>`count(*)::int`,
            })
            .from(productReviews)
            .where(and(eq(productReviews.gymId, gymId), inArray(productReviews.productId, ids)))
            .groupBy(productReviews.productId)
        : [];
      const ratingMap = new Map(ratingRows.map((r) => [r.productId, { avg: Math.round(Number(r.avg) * 10) / 10, count: Number(r.count) }]));

      const items = rows.map((r) => {
        const variants = variantRows
          .filter((v) => v.productId === r.id)
          .map((v) => ({
            id: v.id,
            name: v.name,
            price: toNum(v.price),
            mrp: toNum(v.mrp),
            stock: Math.max(0, toNum(v.stock) - (reserved.get(`${r.id}:${v.id}`) ?? 0)),
          }));
        const productAvailable = Math.max(0, toNum(r.stock) - (reserved.get(`${r.id}:`) ?? 0));
        const rating = ratingMap.get(r.id);
        return {
          ...r,
          mrp: toNum(r.mrp),
          sellingPrice: toNum(r.sellingPrice),
          memberPrice: r.memberPrice == null ? null : toNum(r.memberPrice),
          gstPercent: toNum(r.gstPercent),
          stock: variants.length ? variants.reduce((s, v) => s + v.stock, 0) : productAvailable,
          hasVariants: variants.length > 0,
          variants,
          wished: wishIds.includes(r.id),
          notifyRequested: notifyIds.includes(r.id),
          freeWithPlan: r.isFreeWithPlan && hasActivePlan,
          ratingAvg: rating?.avg ?? null,
          ratingCount: rating?.count ?? 0,
        };
      });

      const cats = await tx
        .selectDistinct({ id: storeCategories.id, name: storeCategories.name })
        .from(products)
        .innerJoin(storeCategories, eq(storeCategories.id, products.categoryId))
        .where(and(eq(products.gymId, gymId), isNull(products.deletedAt), eq(products.status, "active"), eq(products.showInMemberApp, true)))
        .orderBy(asc(storeCategories.name));
      const brands = await tx
        .selectDistinct({ id: storeBrands.id, name: storeBrands.name })
        .from(products)
        .innerJoin(storeBrands, eq(storeBrands.id, products.brandId))
        .where(and(eq(products.gymId, gymId), isNull(products.deletedAt), eq(products.status, "active"), eq(products.showInMemberApp, true)))
        .orderBy(asc(storeBrands.name));

      const settings = await getStoreSettings(gymId, tx);
      let loyaltyBalancePoints = 0;
      let creditLimit = 0;
      let creditUsed = 0;
      if (mem) {
        const [cust] = await tx
          .select({ id: storeCustomers.id, creditLimit: storeCustomers.creditLimit })
          .from(storeCustomers)
          .where(and(eq(storeCustomers.gymId, gymId), eq(storeCustomers.memberId, mem.id)))
          .limit(1);
        if (cust) {
          creditLimit = Number(cust.creditLimit ?? 0);
          const [bal] = await tx
            .select({ bal: sql<number>`coalesce(sum(${storeLoyaltyLedger.points}), 0)::int` })
            .from(storeLoyaltyLedger)
            .where(and(eq(storeLoyaltyLedger.gymId, gymId), eq(storeLoyaltyLedger.customerId, cust.id)));
          loyaltyBalancePoints = Number(bal?.bal ?? 0);
          const [dueRow] = await tx
            .select({ due: sql<number>`coalesce(sum(${sales.due}), 0)::numeric` })
            .from(sales)
            .where(and(eq(sales.gymId, gymId), eq(sales.customerId, cust.id), ne(sales.status, "cancelled")));
          creditUsed = Number(dueRow?.due ?? 0);
        }
      }
      return {
        items,
        categories: cats.filter((c) => c.id && c.name),
        brands: brands.filter((b) => b.id && b.name),
        payment: { storeName: settings.name, upiId: settings.upiId, upiQrUrl: settings.upiQrUrl, pickupInstructions: settings.orderPickupInstructions },
        loyalty: { enabled: settings.loyaltyEnabled, balance: loyaltyBalancePoints, pointsPerRupee: settings.pointsPerRupee },
        account: {
          allowDue: settings.memberOrderAllowDue,
          creditLimit,
          used: creditUsed,
          available: creditLimit > 0 ? Math.max(0, creditLimit - creditUsed) : null,
        },
      };
    });
    // Stock back aaya to "notify me" walon ko alert (best-effort).
    // Must await: otherwise the pending promise is cancelled when the response is sent.
    await notifyBackInStock(gymId, data.items.filter((i) => i.stock > 0).map((i) => i.id));
    return NextResponse.json({ ...data, total: data.items.length });
  } catch (e) {
    console.error("[member/store/catalog]", e);
    return NextResponse.json({ code: "ERROR", message: "Catalog failed to load" }, { status: 500 });
  }
}
