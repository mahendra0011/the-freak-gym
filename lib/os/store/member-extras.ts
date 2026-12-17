import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { members, orders, productNotifyRequests, productReviews, products, users, wishlist } from "@/lib/db/schema";
import { StoreError } from "./core";

/* ------------------------------ wishlist ------------------------------ */

export async function toggleWishlist(gymId: string, memberId: string, productId: string): Promise<{ wished: boolean }> {
  return withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ id: wishlist.id })
      .from(wishlist)
      .where(and(eq(wishlist.gymId, gymId), eq(wishlist.memberId, memberId), eq(wishlist.productId, productId)))
      .limit(1);
    if (existing) {
      await tx.delete(wishlist).where(eq(wishlist.id, existing.id));
      return { wished: false };
    }
    await tx.insert(wishlist).values({ gymId, memberId, productId });
    return { wished: true };
  });
}

export async function listWishlistIds(gymId: string, memberId: string): Promise<string[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({ productId: wishlist.productId })
      .from(wishlist)
      .where(and(eq(wishlist.gymId, gymId), eq(wishlist.memberId, memberId)));
    return rows.map((r) => r.productId);
  });
}

/* --------------------------- back-in-stock ---------------------------- */

export async function toggleNotifyRequest(gymId: string, memberId: string, productId: string): Promise<{ notify: boolean }> {
  return withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ id: productNotifyRequests.id })
      .from(productNotifyRequests)
      .where(
        and(
          eq(productNotifyRequests.gymId, gymId),
          eq(productNotifyRequests.memberId, memberId),
          eq(productNotifyRequests.productId, productId)
        )
      )
      .limit(1);
    if (existing) {
      await tx.delete(productNotifyRequests).where(eq(productNotifyRequests.id, existing.id));
      return { notify: false };
    }
    await tx.insert(productNotifyRequests).values({ gymId, memberId, productId });
    return { notify: true };
  });
}

export async function listNotifyProductIds(gymId: string, memberId: string): Promise<string[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({ productId: productNotifyRequests.productId })
      .from(productNotifyRequests)
      .where(and(eq(productNotifyRequests.gymId, gymId), eq(productNotifyRequests.memberId, memberId), isNull(productNotifyRequests.notifiedAt)));
    return rows.map((r) => r.productId);
  });
}

/**
 * when catalog khulta is: jin products ka stock back aaya is unke pending
 * "notify me" members ko in-app alert send (best-effort, ek hi baar).
 */
export async function notifyBackInStock(gymId: string, productIds: string[]): Promise<void> {
  if (!productIds.length) return;
  try {
    const pending = await withTenant(gymId, async (tx) =>
      tx
        .select({ id: productNotifyRequests.id, memberId: productNotifyRequests.memberId, productName: products.name })
        .from(productNotifyRequests)
        .innerJoin(products, eq(products.id, productNotifyRequests.productId))
        .where(
          and(
            eq(productNotifyRequests.gymId, gymId),
            inArray(productNotifyRequests.productId, productIds),
            isNull(productNotifyRequests.notifiedAt),
            sql`${products.stock} > 0`
          )
        )
        .limit(200)
    );
    if (!pending.length) return;
    const { notifyMemberUser } = await import("@/lib/os/notifications");
    for (const p of pending) {
      try {
        await notifyMemberUser(gymId, p.memberId, {
          title: "Back in stock",
          body: `${p.productName} ab available is - order kar lo!`,
          url: "/member/store",
        });
      } catch {
        /* best-effort */
      }
    }
    await withTenant(gymId, (tx) =>
      tx
        .update(productNotifyRequests)
        .set({ notifiedAt: new Date() })
        .where(inArray(productNotifyRequests.id, pending.map((p) => p.id)))
    );
  } catch {
    /* notification best-effort - catalog load na ruke */
  }
}

/* ------------------------------- reviews ------------------------------ */

function maskName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export type ReviewView = { id: string; name: string; rating: number; comment: string | null; createdAt: string };

export async function listProductReviews(
  gymId: string,
  productId: string
): Promise<{ avg: number | null; count: number; items: ReviewView[] }> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({ id: productReviews.id, rating: productReviews.rating, comment: productReviews.comment, createdAt: productReviews.createdAt, name: users.name })
      .from(productReviews)
      .innerJoin(members, eq(members.id, productReviews.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .where(and(eq(productReviews.gymId, gymId), eq(productReviews.productId, productId)))
      .orderBy(desc(productReviews.createdAt))
      .limit(50);
    const count = rows.length;
    const avg = count ? Math.round((rows.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : null;
    return {
      avg,
      count,
      items: rows.map((r) => ({ id: r.id, name: maskName(r.name ?? "Member"), rating: r.rating, comment: r.comment, createdAt: r.createdAt.toISOString() })),
    };
  });
}

export async function addProductReview(
  gymId: string,
  memberId: string,
  input: { productId: string; orderId?: string | null; rating: number; comment?: string | null }
): Promise<void> {
  const rating = Math.round(Number(input.rating));
  if (!(rating >= 1 && rating <= 5)) throw new StoreError("INVALID_RATING", "Rating 1 se 5 ke beech do", 422);
  await withTenant(gymId, async (tx) => {
    if (input.orderId) {
      const [o] = await tx
        .select({ id: orders.id, status: orders.status, memberId: orders.memberId })
        .from(orders)
        .where(and(eq(orders.id, input.orderId), eq(orders.gymId, gymId)))
        .limit(1);
      if (!o || o.memberId !== memberId) throw new StoreError("NOT_FOUND", "Order not found", 404);
      if (o.status !== "completed") throw new StoreError("ORDER_NOT_COMPLETED", "Completed order hi rate ho can", 409);
    }
    // Ek member ek product ko ek hi baar rate kare (order_id NULL par DB unique
    // constraint enforce not hoti, isliye explicit check).
    const [dup] = await tx
      .select({ id: productReviews.id })
      .from(productReviews)
      .where(
        and(
          eq(productReviews.gymId, gymId),
          eq(productReviews.memberId, memberId),
          eq(productReviews.productId, input.productId),
          input.orderId ? eq(productReviews.orderId, input.orderId) : sql`${productReviews.orderId} is null`
        )
      )
      .limit(1);
    if (dup) throw new StoreError("ALREADY_REVIEWED", "Ye product first review has already been done", 409);
    try {
      await tx.insert(productReviews).values({
        gymId,
        memberId,
        productId: input.productId,
        orderId: input.orderId ?? null,
        rating,
        comment: input.comment?.trim() || null,
      });
    } catch (e) {
      const err = e as { code?: string; cause?: { code?: string } };
      if (err?.code === "23505" || err?.cause?.code === "23505") {
        throw new StoreError("ALREADY_REVIEWED", "Ye product first review has already been done", 409);
      }
      throw e;
    }
  });
}
