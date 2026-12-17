import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getPaymentById } from "@/lib/os/billing";
import { getGymSettings } from "@/lib/os/settings";
import { buildReceiptPdf } from "@/lib/os/pdf";

/** GET — download official Payment Receipt PDF. Staff/owner, or were member it belongs to. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ code: "UNAUTHORIZED", message: "Login required" }, { status: 401 });
  }
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }

  const { id } = await params;
  const [payment, gym] = await Promise.all([
    getPaymentById(user.gymId, id),
    getGymSettings(user.gymId),
  ]);
  if (!payment) {
    return NextResponse.json({ code: "NOT_FOUND", message: "Payment receipt not found" }, { status: 404 });
  }

  // Staff need a billing permission (owner always passes).
  if (user.role !== "member") {
    const { permissionsForUser } = await import("@/lib/auth/service");
    const { hasPermission } = await import("@/lib/auth/permissions");
    const perms = await permissionsForUser(user);
    if (
      !hasPermission({ role: user.role, perms }, "billing.collect") &&
      !hasPermission({ role: user.role, perms }, "reports.view")
    ) {
      return NextResponse.json({ code: "FORBIDDEN", message: "You do not have permission to download receipts" }, { status: 403 });
    }
  }

  if (user.role === "member") {
    const { getMemberIdByUserId } = await import("@/lib/os/members");
    const memberId = await getMemberIdByUserId(user.gymId, user.id).catch(() => null);
    if (!memberId || memberId !== payment.memberId) {
      return NextResponse.json({ code: "FORBIDDEN", message: "This receipt does not belong to you" }, { status: 403 });
    }
  }

  const receiptNo = payment.invoiceNo
    ? `REC-${payment.invoiceNo.replace(/^INV-?/i, "")}`
    : `REC-${payment.id.slice(0, 8).toUpperCase()}`;

  const doc = buildReceiptPdf({
    receiptNo,
    gymName: gym?.name ?? "were FREAK GYM",
    gymAddress: gym?.address ?? null,
    gymGstNo: gym?.gstNo ?? null,
    memberName: payment.memberName,
    memberCode: payment.memberCode,
    memberPhone: payment.phone,
    amount: payment.amount,
    mode: payment.mode,
    status: payment.status,
    paidAt: payment.paidAt,
    txnId: payment.txnId ?? payment.providerRef,
    invoiceNo: payment.invoiceNo,
    invoiceTotal: payment.invoiceTotal,
    invoicePaid: payment.invoicePaid,
    items: payment.items,
    currency: gym?.currency ?? "INR",
  });

  const buffer = await renderToBuffer(doc);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${receiptNo.replace(/\//g, "-")}.pdf"`,
    },
  });
}
