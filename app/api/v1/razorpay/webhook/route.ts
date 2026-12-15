import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * POST /api/v1/razorpay/webhook
 * Razorpay webhook: payment.captured / order.paid record the payment in DB
 * (backup confirmation if the member closes checkout before verify returns).
 * Secured by the Razorpay webhook secret (X-Razorpay-Signature header).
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

  const declaredLen = Number(req.headers.get("content-length") ?? 0);
  if (declaredLen > 65_536) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }
  const body = await req.text();
  if (body.length > 65_536) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const expected = createHmac("sha256", secret).update(body).digest("hex");
  const expectedBuf = Buffer.from(expected);
  const givenBuf = Buffer.from(signature);
  const valid =
    expectedBuf.length === givenBuf.length && timingSafeEqual(expectedBuf, givenBuf);
  if (!valid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: {
    event?: string;
    payload?: {
      payment?: { entity?: Record<string, unknown> };
      order?: { entity?: Record<string, unknown> };
    };
  };
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const eventType = event.event;
  const payment = event.payload?.payment?.entity;
  const order = event.payload?.order?.entity;

  if ((eventType === "payment.captured" || eventType === "order.paid") && payment) {
    const notes = (payment.notes ?? order?.notes ?? {}) as Record<string, string>;
    const gymId = notes.gymId;
    const invoiceId = notes.invoiceId;
    const paymentId = typeof payment.id === "string" ? payment.id : "";
    const orderId =
      typeof payment.order_id === "string"
        ? payment.order_id
        : typeof order?.id === "string"
          ? order.id
          : "";
    const amountPaise = typeof payment.amount === "number" ? payment.amount : 0;

    if (gymId && invoiceId && paymentId) {
      try {
        const { recordWebhookPayment } = await import("@/lib/os/razorpay");
        const res = await recordWebhookPayment({
          gymId,
          invoiceId,
          razorpayPaymentId: paymentId,
          razorpayOrderId: orderId,
          amountPaise,
        });
        if (!res.ok) {
          console.error("[razorpay/webhook] record failed:", res.error, { invoiceId, paymentId });
        }
      } catch (err) {
        console.error("[razorpay/webhook] record threw:", err);
      }
    } else {
      console.warn("[razorpay/webhook] captured payment missing notes (gymId/invoiceId):", {
        paymentId,
        orderId,
      });
    }
  }

  if (eventType === "payment.failed") {
    console.warn("[razorpay/webhook] payment failed:", payment?.id, payment?.error_description);
  }

  return NextResponse.json({ ok: true });
}
