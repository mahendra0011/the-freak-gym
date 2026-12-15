import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth/guard";
import { verifyAndRecordPayment } from "@/lib/os/razorpay";
import { z } from "zod";

const schema = z.object({
  razorpayOrderId: z.string(),
  razorpayPaymentId: z.string(),
  razorpaySignature: z.string(),
  invoiceId: z.string().uuid(),
});

export async function POST(req: Request) {
  const auth = await requireApi("billing.collect");
  if ("response" in auth) return auth.response;

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const user = auth.user;
  if (!user.gymId) {
    return NextResponse.json({ error: "No gym assigned to this account" }, { status: 400 });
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
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

/**
 * Razorpay webhook endpoint (POST /api/v1/razorpay/webhook)
 * Razorpay sends payment.captured, payment.failed, etc.
 */
export async function GET() {
  return NextResponse.json({ ok: true, message: "Webhook endpoint. Use POST." });
}