"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { BillingError, recordPayment, type PaymentMode } from "@/lib/os/billing";

const inputSchema = z.object({
  invoiceId: z.string().uuid("Select an invoice"),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  mode: z.enum(["cash", "upi", "card", "netbanking", "cheque", "online"]),
});

export async function collectPaymentAction(input: {
  invoiceId: string;
  amount: number;
  mode: string;
}): Promise<{ ok: boolean; error?: string; invoiceNo?: string }> {
  const user = await requirePermission("billing.collect");

  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) {
    return { ok: false, error: "Database is not configured yet. Please try again later." };
  }

  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  try {
    const result = await recordPayment(user.gymId, user.id, {
      invoiceId: parsed.data.invoiceId,
      amount: parsed.data.amount,
      mode: parsed.data.mode as PaymentMode,
    });
    try {
      const { notifyInvoiceMember } = await import("@/lib/os/notifications");
      await notifyInvoiceMember(user.gymId, parsed.data.invoiceId, {
        title: "Payment received",
        body: `₹${parsed.data.amount} payment record done (${parsed.data.mode}).`,
      });
    } catch {
      /* notification best-effort */
    }
    revalidatePath("/owner/billing");
    return { ok: true, invoiceNo: result.invoiceNo };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof BillingError
          ? error.message
          : "Payment could not be recorded. Please try again",
    };
  }
}
