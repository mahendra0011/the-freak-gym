import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { renderInvoicePdf, verifyInvoiceShareToken } from "@/lib/os/invoice-share";

/**
 * GET /api/public/invoice/[id]?t=<token> — invoice PDF for WhatsApp delivery.
 * No session: access is granted by an HMAC-signed, expiring token bound to
 * this exact invoice id (see lib/os/invoice-share.ts).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const gymId = verifyInvoiceShareToken(token, id);
  // Same response for bad token and missing invoice: don't reveal which ids exist.
  if (!gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "NOT_FOUND", message: "Link invalid or expired" }, { status: 404 });
  }
  const pdf = await renderInvoicePdf(gymId, id);
  if (!pdf) {
    return NextResponse.json({ code: "NOT_FOUND", message: "Link invalid or expired" }, { status: 404 });
  }
  return new Response(pdf.buffer as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${pdf.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
