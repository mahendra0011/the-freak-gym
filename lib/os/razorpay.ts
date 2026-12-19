/**
 * FREAK OS · Razorpay integration (B7: online payment links + webhooks)
 *
 * Server-side only. Creates Razorpay orders for dues/invoice payments.
 * Client uses Razorpay Checkout to pay; webhook confirms payment.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { withTenant } from "@/lib/db/client";
import { invoices, payments, dues } from "@/lib/db/schema";
import { eq, and, inArray, sql } from "drizzle-orm";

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

/** Fetch the authoritative order amount from Razorpay (server-to-server). */
export async function fetchRazorpayOrderAmountPaise(orderId: string): Promise<number | null> {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  try {
    const res = await fetch(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`,
      {
        headers: {
          Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
        },
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { amount?: number };
    return typeof data.amount === "number" ? data.amount : null;
  } catch {
    return null;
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
  const expectedBuf = Buffer.from(expected);
  const givenBuf = Buffer.from(razorpaySignature ?? "");
  const isValid =
    expectedBuf.length === givenBuf.length &&
    timingSafeEqual(expectedBuf, givenBuf);

  if (!isValid) return { ok: false, error: "Invalid payment signature" };

  // Bind the recorded amount to what Razorpay actually charged for this
  // order — a valid signature for a tiny order must never settle a large
  // invoice in full. Unverifiable orders are rejected, not credited.
  const chargedPaise = await fetchRazorpayOrderAmountPaise(razorpayOrderId);
  if (chargedPaise == null) {
    return { ok: false, error: "Could not verify payment amount with the provider" };
  }

  let newlyPaid = 0;
  const result = await withTenant(gymId, async (tx) => {
    // Fetch invoice to get amount and member
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!invoice) return { ok: false, error: "Invoice not found" };
    if (invoice.status !== "issued" && invoice.status !== "partially_paid") {
      return { ok: false, error: "Invoice is not payable" };
    }

    // Check idempotency - this gateway payment already recorded?
    const [existing] = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(eq(payments.txnId, razorpayPaymentId))
      .limit(1);
    if (existing) {
      return { ok: true }; // already recorded
    }

    // Only charge the outstanding balance (the invoice may be part-paid).
    const [paidRows] = await tx
      .select({ total: sql<number>`coalesce(sum(${payments.amount}), 0)::float8` })
      .from(payments)
      .where(
        and(
          eq(payments.invoiceId, invoiceId),
          inArray(payments.status, ["paid", "refunded"])
        )
      );
    const alreadyPaid = Number(paidRows?.total ?? 0);
    const remaining = Math.round((Number(invoice.total) - alreadyPaid) * 100) / 100;
    if (remaining <= 0.01) {
      return { ok: true }; // invoice already settled
    }

    // Record only what was actually charged, capped at the outstanding balance.
    const charged = Math.min(chargedPaise / 100, remaining);
    if (charged <= 0.01) {
      return { ok: false, error: "Payment amount does not match the invoice balance" };
    }

    // Record payment
    await tx.insert(payments).values({
      invoiceId,
      memberId: invoice.memberId,
      amount: charged.toFixed(2),
      mode: "online",
      txnId: razorpayPaymentId,
      providerRef: razorpayOrderId,
      status: "paid",
      receivedBy,
      paidAt: new Date(),
    });
    newlyPaid = charged;

    // Update invoice status
    const fullyPaid = alreadyPaid + charged >= Number(invoice.total) - 0.01;
    await tx
      .update(invoices)
      .set({ status: fullyPaid ? "paid" : "partially_paid" })
      .where(eq(invoices.id, invoiceId));

    if (fullyPaid) {
      await tx.update(dues).set({ status: "paid" }).where(eq(dues.invoiceId, invoiceId));
    }

    return { ok: true };
  });
  // After commit, and only for a payment recorded by THIS call (checkout verify
  // and the webhook can both fire; the loser sees "already recorded" and skips).
  if (result.ok && newlyPaid > 0) void notifyInvoice(gymId, invoiceId, newlyPaid);
  return result;
}

/**
 * Record a payment confirmed by the Razorpay webhook (signature already
 * verified at the webhook layer). Idempotent: safe if checkout verify and
 * webhook both fire for the same payment.
 */
export async function recordWebhookPayment({
  gymId,
  invoiceId,
  razorpayPaymentId,
  razorpayOrderId,
  amountPaise,
}: {
  gymId: string;
  invoiceId: string;
  razorpayPaymentId: string;
  razorpayOrderId: string;
  amountPaise: number;
}): Promise<{ ok: boolean; error?: string }> {
  let newlyPaid = 0;
  const result = await withTenant(gymId, async (tx) => {
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!invoice) return { ok: false, error: "Invoice not found" };
    // Never resurrect a void/paid invoice from a late or retried webhook.
    if (invoice.status !== "issued" && invoice.status !== "partially_paid") {
      return { ok: true };
    }

    const [existing] = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(eq(payments.txnId, razorpayPaymentId))
      .limit(1);
    if (existing) return { ok: true };

    const [paidBefore] = await tx
      .select({ total: sql<number>`coalesce(sum(${payments.amount}), 0)::float8` })
      .from(payments)
      .where(
        and(
          eq(payments.invoiceId, invoiceId),
          inArray(payments.status, ["paid", "refunded"])
        )
      );
    const remaining = Math.round((Number(invoice.total) - Number(paidBefore?.total ?? 0)) * 100) / 100;
    if (remaining <= 0.01) return { ok: true };
    const amount = Math.min(amountPaise / 100, remaining);
    if (amount <= 0.01) return { ok: false, error: "Invalid webhook amount" };
    await tx.insert(payments).values({
      invoiceId,
      memberId: invoice.memberId,
      amount: amount.toFixed(2),
      mode: "online",
      txnId: razorpayPaymentId,
      providerRef: razorpayOrderId,
      status: "paid",
      paidAt: new Date(),
    });
    newlyPaid = amount;

    const [paidRows] = await tx
      .select({ total: sql<number>`coalesce(sum(${payments.amount}), 0)::float8` })
      .from(payments)
      .where(
        and(
          eq(payments.invoiceId, invoiceId),
          inArray(payments.status, ["paid", "refunded"])
        )
      );
    const paidTotal = Number(paidRows?.total ?? amount);
    const fullyPaid = paidTotal >= Number(invoice.total) - 0.01;

    await tx
      .update(invoices)
      .set({ status: fullyPaid ? "paid" : "partially_paid" })
      .where(eq(invoices.id, invoiceId));

    if (fullyPaid) {
      await tx.update(dues).set({ status: "paid" }).where(eq(dues.invoiceId, invoiceId));
    }

    return { ok: true };
  });
  if (result.ok && newlyPaid > 0) void notifyInvoice(gymId, invoiceId, newlyPaid);
  return result;
}
/** Fire-and-forget WhatsApp invoice. Lazy import keeps the PDF renderer out of this module's graph and avoids an import cycle. */
function notifyInvoice(gymId: string, invoiceId: string, paid: number): void {
  void import("@/lib/os/invoice-share")
    .then((m) => m.sendInvoiceWhatsApp(gymId, invoiceId, paid))
    .catch((err) => console.error("[invoice-share] load failed:", (err as Error)?.message));
}
