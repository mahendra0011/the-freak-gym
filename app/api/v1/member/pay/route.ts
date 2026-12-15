import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { getMemberPayableInvoice } from "@/lib/os/billing";
import { createRazorpayOrder, getRazorpayKeyId } from "@/lib/os/razorpay";

/**
 * Member-initiated online payment.
 *
 * The member never sends an amount, invoice id or member id: everything is
 * resolved from the session server-side, so a member can only ever pay their
 * own oldest unpaid invoice for the exact outstanding balance.
 */
export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Login required" }, { status: 401 });
  }
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ error: "Online payment is not available" }, { status: 400 });
  }
  if (!getRazorpayKeyId()) {
    return NextResponse.json(
      { error: "Online payment is not configured yet. Please pay at reception." },
      { status: 503 }
    );
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return NextResponse.json({ error: "Member profile not found" }, { status: 404 });
  }

  const payable = await getMemberPayableInvoice(user.gymId, memberId);
  if (!payable || payable.remaining <= 0) {
    return NextResponse.json({ error: "No pending amount to pay" }, { status: 400 });
  }

  const order = await createRazorpayOrder({
    invoiceId: payable.invoiceId,
    amount: payable.remaining,
    memberId,
    gymId: user.gymId,
    receipt: payable.invoiceNo,
    notes: {
      gymId: user.gymId,
      memberId,
      invoiceId: payable.invoiceId,
      source: "member_app",
    },
  });

  if ("error" in order) {
    return NextResponse.json({ error: order.error }, { status: 502 });
  }

  return NextResponse.json({
    data: {
      ...order,
      invoiceId: payable.invoiceId,
      invoiceNo: payable.invoiceNo,
      amountInr: payable.remaining,
    },
  });
}
