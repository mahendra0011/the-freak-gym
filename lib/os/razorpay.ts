/**
 * FREAK OS · Razorpay integration (B7: online payment links + webhooks)
 *
 * Server-side only. Creates Razorpay orders for dues/invoice payments.
 * Client uses Razorpay Checkout to pay; webhook confirms payment.
 */

import { createHmac } from "node:crypto";
import { withTenant } from "@/lib/db/client";
import { invoices, payments, dues } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

export interface RazorpayOrderInput {
  invoiceId: string;
  amount: number; // in INR
  memberId: string;
  gymId: string;
  receipt?: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResponse {
  orderId: string;
  amount: number;
  currency: string;
  key: string;
}

type RazorpayClient = {
  orders: {
    create: (opts: {
      amount: number;
      currency: string;
      receipt: string;
      notes: Record<string, string>;
    }) => Promise<{ id: string; amount: number; currency: string }>;
  };
};

let razorpayInstance: RazorpayClient | null = null;

function getRazorpay(): RazorpayClient | null {
  if (razorpayInstance) return razorpayInstance;
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Razorpay = require("razorpay") as new (opts: {
    key_id: string;
    key_secret: string;
  }) => RazorpayClient;
  razorpayInstance = new Razorpay({ key_id: keyId, key_secret: keySecret });
  return razorpayInstance;
}

export function getRazorpayKeyId(): string | null {
  return process.env.RAZORPAY_KEY_ID ?? null;
}

/** Create a Razorpay order for an invoice/due. Returns order details for checkout. */
export async function createRazorpayOrder(
  input: RazorpayOrderInput
): Promise<RazorpayOrderResponse | { error: string }> {
  const rzp = getRazorpay();
  if (!rzp) return { error: "Razorpay not configured" };

  const amountInPaise = Math.round(input.amount * 100);
  const receipt = input.receipt || `rcpt_${input.invoiceId}_${Date.now()}`;

  try {
    const order = await rzp.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt,
      notes: input.notes || {},
    });

    return {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      key: process.env.RAZORPAY_KEY_ID ?? "",
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Order creation failed" };
  }
}

/** Verify Razorpay payment signature and record payment in DB. */
export async function verifyAndRecordPayment({
  gymId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  invoiceId,
  receivedBy,
}: {
  gymId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  invoiceId: string;
  receivedBy: string;
}): Promise<{ ok: boolean; error?: string }> {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) return { ok: false, error: "Razorpay not configured" };

  const expected = createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
  const isValid = expected === razorpaySignature;

  if (!isValid) return { ok: false, error: "Invalid payment signature" };

  return withTenant(gymId, async (tx) => {
    // Fetch invoice to get amount and member
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(eq(invoices.id, invoiceId))
      .limit(1);
    if (!invoice) return { ok: false, error: "Invoice not found" };

    // Check idempotency - payment already recorded?
    const [existing] = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.invoiceId, invoiceId), eq(payments.status, "paid")))
      .limit(1);
    if (existing) {
      return { ok: true }; // already recorded
    }

    // Record payment
    await tx.insert(payments).values({
      invoiceId,
      memberId: invoice.memberId,
      amount: invoice.total,
      mode: "online",
      txnId: razorpayPaymentId,
      providerRef: razorpayOrderId,
      status: "paid",
      receivedBy,
      paidAt: new Date(),
    });

    // Update invoice status
    const newPaid = Number(invoice.total); // simplified: full payment
    const fullyPaid = newPaid >= Number(invoice.total) - 0.01;
    await tx
      .update(invoices)
      .set({ status: fullyPaid ? "paid" : "partially_paid" })
      .where(eq(invoices.id, invoiceId));

    if (fullyPaid) {
      await tx.update(dues).set({ status: "paid" }).where(eq(dues.invoiceId, invoiceId));
    }

    return { ok: true };
  });
}