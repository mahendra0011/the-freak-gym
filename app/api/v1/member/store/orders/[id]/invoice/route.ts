import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { getStoreSettings } from "@/lib/os/store/core";
import { memberOrderInvoiceData } from "@/lib/os/store/member-orders";
import { getSale } from "@/lib/os/store/pos";
import { pdfResponse, renderStoreDocPdf } from "@/lib/os/store/pdf";
import { formatINR } from "@/lib/os/format";
import { NextResponse } from "next/server";

/** GET /api/v1/member/store/orders/[id]/invoice - own order invoice PDF. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  const { id } = await params;
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return NextResponse.json({ message: "Member profile not found" }, { status: 404 });

  let saleId: string;
  try {
    const row = await memberOrderInvoiceData(user.gymId, memberId, id);
    saleId = row.saleId!;
  } catch {
    return NextResponse.json({ message: "Invoice now could not be generated" }, { status: 404 });
  }
  const [sale, settings] = await Promise.all([getSale(user.gymId, saleId), getStoreSettings(user.gymId)]);
  if (!sale) return NextResponse.json({ message: "Invoice not found" }, { status: 404 });

  const buf = await renderStoreDocPdf({
    title: "TAX INVOICE",
    docNo: sale.invoiceNo,
    storeName: settings.name,
    storeAddress: settings.address,
    storeGstin: settings.gstin,
    storePhone: settings.phone,
    meta: [
      { label: "Date", value: sale.createdAt.slice(0, 10) },
      { label: "Customer", value: sale.customerName || "Walk-in" },
      { label: "Status", value: sale.status.toUpperCase() },
    ],
    columns: [
      { key: "name", label: "Item", width: 40 },
      { key: "qty", label: "Qty", width: 10, align: "right" },
      { key: "price", label: "Rate", width: 15, align: "right" },
      { key: "gst", label: "GST%", width: 10, align: "right" },
      { key: "total", label: "Amount", width: 25, align: "right" },
    ],
    rows: sale.items.map((it) => ({
      name: it.productName,
      qty: it.qty,
      price: formatINR(it.price, { decimals: true }),
      gst: `${it.gstPercent}%`,
      total: formatINR(it.lineTotal, { decimals: true }),
    })),
    totals: [
      { label: "Subtotal", value: formatINR(sale.subtotal, { decimals: true }) },
      { label: "Discount", value: `- ${formatINR(sale.discount, { decimals: true })}` },
      { label: "Tax", value: formatINR(sale.tax, { decimals: true }) },
      { label: "Round off", value: formatINR(sale.roundOff, { decimals: true }) },
      { label: `Total (Paid ${formatINR(sale.paid, { decimals: true })} / Due ${formatINR(sale.due, { decimals: true })})`, value: formatINR(sale.total, { decimals: true }) },
    ],
    footer: [settings.invoiceFooter, settings.invoiceTerms].filter(Boolean).join("\n"),
  });
  return pdfResponse(buf, `${sale.invoiceNo}.pdf`, true);
}
