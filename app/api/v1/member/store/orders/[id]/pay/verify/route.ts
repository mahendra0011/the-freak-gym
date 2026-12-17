import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { StoreError } from "@/lib/os/store/core";
import { verifyOrderGatewayPayment } from "@/lib/os/store/member-orders";

const schema = z.object({
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

/** POST /api/v1/member/store/orders/[id]/pay/verify - verify signature + record payment. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  const { id } = await params;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Invalid payment response" }, { status: 400 });
  try {
    const memberId = await getMemberIdByUserId(user.gymId, user.id);
    if (!memberId) return NextResponse.json({ message: "Member profile not found" }, { status: 404 });
    await verifyOrderGatewayPayment(user.gymId, memberId, { orderId: id, ...parsed.data });
    return NextResponse.json({ data: { ok: true } });
  } catch (e) {
    if (e instanceof StoreError) return NextResponse.json({ message: e.message, code: e.code }, { status: e.status });
    console.error("[member/store/orders pay verify]", e);
    return NextResponse.json({ message: "Payment could not be confirmed" }, { status: 500 });
  }
}
