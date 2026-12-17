import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getInvoiceById } from "@/lib/os/billing";
import { getGymSettings } from "@/lib/os/settings";
import { buildInvoicePdf } from "@/lib/os/pdf";

/** GET — download GST invoice as PDF (B8). Staff/owner, or were member it belongs to. */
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
  const [invoice, gym] = await Promise.all([
    getInvoiceById(user.gymId, id),
    getGymSettings(user.gymId),
  ]);
  if (!invoice) {
    return NextResponse.json({ code: "NOT_FOUND", message: "Invoice not found" }, { status: 404 });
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
      return NextResponse.json({ code: "FORBIDDEN", message: "You do not have permission to download invoices" }, { status: 403 });
    }
  }

  // Members may only download their own invoices.
  if (user.role === "member") {
    const { getMemberIdByUserId } = await import("@/lib/os/members");
    const memberId = await getMemberIdByUserId(user.gymId, user.id).catch(() => null);
    if (!memberId || memberId !== invoice.memberId) {
      return NextResponse.json({ code: "FORBIDDEN", message: "This invoice does not belong to you" }, { status: 403 });
    }
  }

  const doc = buildInvoicePdf({
    invoiceNo: invoice.invoiceNo,
    gymName: gym?.name ?? "were FREAK GYM",
    gymAddress: gym?.address ?? null,
    gymGstNo: gym?.gstNo ?? null,
    memberName: invoice.memberName,
    memberCode: invoice.memberCode,
    memberPhone: invoice.phone,
    items: invoice.items,
    subtotal: Number(invoice.subtotal),
    discount: Number(invoice.discount),
    gst: Number(invoice.gst),
    total: Number(invoice.total),
    paid: invoice.paid,
    status: invoice.status,
    issuedAt: invoice.issuedAt,
    payments: invoice.payments,
    currency: gym?.currency ?? "INR",
  });

  const buffer = await renderToBuffer(doc);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${invoice.invoiceNo.replace(/\//g, "-")}.pdf"`,
    },
  });
}
