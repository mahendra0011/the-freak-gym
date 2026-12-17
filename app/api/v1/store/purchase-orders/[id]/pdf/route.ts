import { apiError } from "@/lib/auth/guard";
import { isUuid, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getStoreSettings } from "@/lib/os/store/core";
import { pdfResponse, renderStoreDocPdf } from "@/lib/os/store/pdf";
import { listPurchaseOrders } from "@/lib/os/store/purchases";
import { formatINR } from "@/lib/os/format";

/** GET /api/v1/store/purchase-orders/[id]/pdf — A4 purchase order PDF. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const rows = await listPurchaseOrders(ctx.gymId, 1000);
    const po = rows.find((r) => r.id === id);
    if (!po) return apiError(404, "NOT_FOUND", "Purchase order not found");
    const settings = await getStoreSettings(ctx.gymId);
    let subtotal = 0;
    let tax = 0;
    const tableRows = po.items.map((it) => {
      const base = it.qty * it.rate;
      const lineTax = (base * (it.gstPercent || 0)) / 100;
      subtotal += base;
      tax += lineTax;
      return {
        name: it.productName,
        qty: it.qty,
        rate: formatINR(it.rate, { decimals: true }),
        gst: `${it.gstPercent}%`,
        total: formatINR(base + lineTax, { decimals: true }),
      };
    });
    const buf = await renderStoreDocPdf({
      title: "PURCHASE ORDER",
      docNo: po.poNo,
      storeName: settings.name,
      storeAddress: settings.address,
      storeGstin: settings.gstin,
      storePhone: settings.phone,
      meta: [
        { label: "Supplier", value: po.supplierName },
        { label: "Status", value: po.status.toUpperCase() },
        { label: "Created", value: po.createdAt.slice(0, 10) },
        { label: "Expected", value: po.expectedDate || "-" },
      ],
      columns: [
        { key: "name", label: "Item", width: 44 },
        { key: "qty", label: "Qty", width: 10, align: "right" },
        { key: "rate", label: "Rate", width: 16, align: "right" },
        { key: "gst", label: "GST%", width: 10, align: "right" },
        { key: "total", label: "Amount", width: 20, align: "right" },
      ],
      rows: tableRows,
      totals: [
        { label: "Subtotal", value: formatINR(subtotal, { decimals: true }) },
        { label: "Tax", value: formatINR(tax, { decimals: true }) },
        { label: "Total", value: formatINR(po.total, { decimals: true }) },
      ],
      footer: po.notes || settings.invoiceTerms || null,
    });
    return pdfResponse(buf, `${po.poNo}.pdf`, true);
  } catch (e) {
    return storeApiError(e, "PO PDF ban nahi paya");
  }
}
