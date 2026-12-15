import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { getMemberPayableInvoice } from "@/lib/os/billing";
import { verifyAndRecordPayment } from "@/lib/os/razorpay";

const schema = z.object({
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
  invoiceId: z.string().uuid(),
});

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Login required" }, { status: 401 });
  }
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ error: "Online payment is not available" }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return NextResponse.json({ error: "Member profile not found" }, { status: 404 });
  }

  // Only allow paying an invoice that is actually outstanding for this member.
  const payable = await getMemberPayableInvoice(user.gymId, memberId);
  if (!payable || payable.invoiceId !== parsed.data.invoiceId) {
    return NextResponse.json({ error: "Invoice is not payable" }, { status: 400 });
  }

  const result = await verifyAndRecordPayment({
    gymId: user.gymId,
    razorpayOrderId: parsed.data.razorpayOrderId,
    razorpayPaymentId: parsed.data.razorpayPaymentId,
    razorpaySignature: parsed.data.razorpaySignature,
    invoiceId: parsed.data.invoiceId,
    receivedBy: user.id,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error ?? "Payment verification failed" }, { status: 400 });
  }

  return NextResponse.json({ data: { ok: true } });
}
