import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { getRazorpayKeyId } from "@/lib/os/razorpay";
import { StoreError } from "@/lib/os/store/core";
import { createOrderGatewayIntent } from "@/lib/os/store/member-orders";

/** POST /api/v1/member/store/orders/[id]/pay - create a Razorpay order for this order. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  if (!getRazorpayKeyId()) {
    return NextResponse.json({ message: "Online payment is not configured yet. Please pay manually or at reception." }, { status: 503 });
  }
  const { id } = await params;
  try {
    const memberId = await getMemberIdByUserId(user.gymId, user.id);
    if (!memberId) return NextResponse.json({ message: "Member profile not found" }, { status: 404 });
    const data = await createOrderGatewayIntent(user.gymId, memberId, id);
    return NextResponse.json({ data });
  } catch (e) {
    if (e instanceof StoreError) return NextResponse.json({ message: e.message, code: e.code }, { status: e.status });
    console.error("[member/store/orders pay]", e);
    return NextResponse.json({ message: "Could not start payment" }, { status: 500 });
  }
}
