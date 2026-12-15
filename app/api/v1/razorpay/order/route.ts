import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth/guard";
import { createRazorpayOrder } from "@/lib/os/razorpay";
import { z } from "zod";

const schema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  memberId: z.string().uuid(),
  gymId: z.string().uuid(),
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

  const result = await createRazorpayOrder({
    invoiceId: parsed.data.invoiceId,
    amount: parsed.data.amount,
    memberId: parsed.data.memberId,
    gymId: parsed.data.gymId,
    receipt: parsed.data.receipt,
    notes: { gymId: parsed.data.gymId, memberId: parsed.data.memberId, invoiceId: parsed.data.invoiceId },
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json(result);
}