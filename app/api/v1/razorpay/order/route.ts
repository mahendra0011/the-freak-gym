import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth/guard";
import { createRazorpayOrder } from "@/lib/os/razorpay";
import { getInvoiceById } from "@/lib/os/billing";
import { z } from "zod";

const schema = z.object({
  invoiceId: z.string().uuid(),
  // Accepted for client compatibility but IGNORED: the charged amount is
  // always resolved server-side from the invoice's outstanding balance.
  amount: z.coerce.number().positive().optional(),
  memberId: z.string().uuid().optional(),
  gymId: z.string().uuid().optional(),
  receipt: z.string().optional(),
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
    return NextResponse.json({ error: "No gym linked to this account" }, { status: 400 });
  }

  const invoice = await getInvoiceById(user.gymId, parsed.data.invoiceId);
  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  if (invoice.status !== "issued" && invoice.status !== "partially_paid") {
    return NextResponse.json({ error: "Invoice is not payable" }, { status: 400 });
  }
  const remaining = Math.round((Number(invoice.total) - invoice.paid) * 100) / 100;
  if (remaining <= 0.01) {
    return NextResponse.json({ error: "Invoice is already settled" }, { status: 400 });
  }

  const result = await createRazorpayOrder({
    invoiceId: invoice.id,
    amount: remaining,
    memberId: invoice.memberId,
    gymId: user.gymId,
    receipt: parsed.data.receipt,
    notes: {
      gymId: user.gymId,
      memberId: invoice.memberId,
      invoiceId: invoice.id,
    },
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json(result);
}
