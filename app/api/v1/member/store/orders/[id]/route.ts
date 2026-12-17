import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { getMemberOrder } from "@/lib/os/store/member-orders";

/** GET /api/v1/member/store/orders/[id] - own order detail (items, payments, timeline). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  const { id } = await params;
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return NextResponse.json({ message: "Member profile not found" }, { status: 404 });
  const order = await getMemberOrder(user.gymId, memberId, id);
  if (!order) return NextResponse.json({ message: "Order not found" }, { status: 404 });
  return NextResponse.json({ order });
}
