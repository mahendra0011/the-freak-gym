import { apiError } from "@/lib/auth/guard";
import { isUuid, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getStoreSettings } from "@/lib/os/store/core";
import { pdfResponse, renderStoreDocPdf } from "@/lib/os/store/pdf";
import { getPurchase } from "@/lib/os/store/purchases";
import { formatINR } from "@/lib/os/format";

/** GET /api/v1/store/purchases/[id]/pdf — A4 purchase bill PDF. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const purchase = await getPurchase(ctx.gymId, id);
    if (!purchase) return apiError(404, "NOT_FOUND", "Purchase not found");
    const settings = await getStoreSettings(ctx.gymId);
    const buf = await renderStoreDocPdf({
      title: "PURCHASE BILL",
      docNo: purchase.purchaseNo,
      storeName: settings.name,
      storeAddress: settings.address,
      storeGstin: settings.gstin,
      storePhone: settings.phone,
      meta: [
        { label: "Supplier", value: purchase.supplierName },
        { label: "Date", value: purchase.purchaseDate },
        { label: "Supplier bill", value: purchase.supplierInvoiceNo || "-" },
        { label: "Status", value: purchase.status.toUpperCase() },
      ],
      columns: [
        { key: "name", label: "Item", width: 40 },
        { key: "qty", label: "Qty", width: 10, align: "right" },
        { key: "rate", label: "Rate", width: 15, align: "right" },
        { key: "gst", label: "GST%", width: 10, align: "right" },
        { key: "total", label: "Amount", width: 25, align: "right" },
      ],
      rows: purchase.items.map((it) => ({
        name: it.productName,
        qty: it.qty,
        rate: formatINR(it.rate, { decimals: true }),
        gst: `${it.gstPercent}%`,
        total: formatINR(it.lineTotal, { decimals: true }),
      })),
      totals: [
        { label: "Subtotal", value: formatINR(purchase.subtotal, { decimals: true }) },
        { label: "Discount", value: `- ${formatINR(purchase.discount, { decimals: true })}` },
        { label: "Tax", value: formatINR(purchase.taxTotal, { decimals: true }) },
        { label: "Round off", value: formatINR(purchase.roundOff, { decimals: true }) },
        { label: `Total (Paid ${formatINR(purchase.paid, { decimals: true })} / Due ${formatINR(purchase.due, { decimals: true })})`, value: formatINR(purchase.total, { decimals: true }) },
      ],
      footer: [purchase.notes, settings.invoiceTerms].filter(Boolean).join("\n") || null,
    });
    return pdfResponse(buf, `${purchase.purchaseNo}.pdf`, true);
  } catch (e) {
    return storeApiError(e, "Purchase PDF ban nahi paya");
  }
}
