import { NextResponse } from "next/server";

/**
 * POST /api/v1/razorpay/webhook
 * Razorpay webhook: payment.captured, payment.failed, order.paid, etc.
 * Secured by Razorpay webhook secret (X-Razorpay-Signature header).
 */
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook secret not configured" }, { status: 500 });
  }

  const signature = req.headers.get("x-razorpay-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 401 });
  }

  const body = await req.text();

  // Verify webhook signature
  const crypto = await import("node:crypto");
  const expected = crypto
    .createHmac("sha256", secret)
    .update(body)
    .digest("hex");

  if (expected !== signature) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const event = JSON.parse(body);
  const { event: eventType, payload } = event;

  // Handle payment.captured
  if (eventType === "payment.captured") {
    const payment = payload.payment?.entity;
    if (payment) {
      // Record payment in DB via internal API or direct DB call
      console.log("Razorpay payment captured:", payment.id, payment.order_id, payment.amount);
      // TODO: integrate with verifyAndRecordPayment or direct DB insert
    }
  }

  return NextResponse.json({ ok: true });
}