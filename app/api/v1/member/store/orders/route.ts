import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { StoreError } from "@/lib/os/store/core";
import { listMemberOrders, placeMemberOrder } from "@/lib/os/store/member-orders";

export const runtime = "nodejs";

const placeSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        variantId: z.string().uuid().nullish(),
        qty: z.number().positive().max(999),
      })
    )
    .min(1)
    .max(30),
  note: z.string().max(500).nullish(),
  fulfillmentType: z.enum(["pickup", "delivery"]).optional(),
  deliveryAddress: z.string().max(500).nullish(),
  couponCode: z.string().max(24).nullish(),
  redeemPoints: z.number().min(0).max(100000).optional(),
  payLater: z.boolean().optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ items: [] });

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return NextResponse.json({ items: [] });
  const items = await listMemberOrders(user.gymId, memberId);
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  }
  try {
    const parsed = placeSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ message: parsed.error.issues[0]?.message ?? "Invalid order" }, { status: 400 });
    }
    const memberId = await getMemberIdByUserId(user.gymId, user.id);
    if (!memberId) return NextResponse.json({ message: "Member profile not found" }, { status: 404 });

    const order = await placeMemberOrder(user.gymId, user.id, parsed.data);
    try {
      const { notifyGymTeam } = await import("@/lib/os/notifications");
      await notifyGymTeam(user.gymId, {
        title: "New store order",
        body: `${order.orderNo} · ₹${order.total} · payment pending`,
        url: "/owner/store/orders",
      });
    } catch {
      /* notification best-effort */
    }
    return NextResponse.json({ ok: true, order }, { status: 201 });
  } catch (e) {
    if (e instanceof StoreError) {
      return NextResponse.json({ message: e.message, code: e.code }, { status: e.status });
    }
    console.error("[member/store/orders POST]", e);
    return NextResponse.json({ message: "Order could not be placed" }, { status: 500 });
  }
}
