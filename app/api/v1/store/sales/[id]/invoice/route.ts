import { apiError } from "@/lib/auth/guard";
import { canDo, isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getStoreSettings } from "@/lib/os/store/core";
import { getSale, hideSaleCost } from "@/lib/os/store/pos";
import { pdfResponse, renderStoreDocPdf } from "@/lib/os/store/pdf";
import { formatINR } from "@/lib/os/format";

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** GET /api/v1/store/sales/[id]/invoice?format=json|html|thermal|pdf */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.pos");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const format = (new URL(req.url).searchParams.get("format") ?? "json").toLowerCase();
  const autoPrint = new URL(req.url).searchParams.get("print") === "1";
  try {
    const sale = await getSale(ctx.gymId, id);
    if (!sale) return apiError(404, "NOT_FOUND", "Sale not found");
    if (format === "json") return okJson(canDo(ctx, "store.cost.view") ? sale : hideSaleCost(sale));
    const settings = await getStoreSettings(ctx.gymId);
    if (format === "pdf") {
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
          { label: "Phone", value: sale.customerPhone || "-" },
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
    // html / thermal
    const thermal = format === "thermal";
    const thermalWidth = settings.invoiceTemplate === "thermal_58" ? "56mm" : "76mm";
    const rowsHtml = sale.items
      .map(
        (it) =>
          `<tr><td>${esc(it.productName)}</td><td class="r">${esc(it.qty)}</td><td class="r">${esc(it.price.toFixed(2))}</td><td class="r">${esc(it.gstPercent)}%</td><td class="r">${esc(it.lineTotal.toFixed(2))}</td></tr>`
      )
      .join("");
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(sale.invoiceNo)}</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:0;padding:${thermal ? "8px" : "24px"};font-size:${thermal ? "11px" : "13px"};${thermal ? `width:${thermalWidth};` : "max-width:780px;margin:0 auto;"}}
h1{font-size:${thermal ? "15px" : "20px"};margin:0 0 2px} .muted{color:#555;font-size:${thermal ? "10px" : "12px"}}
.head{display:flex;justify-content:space-between;border-bottom:1px solid #111;padding-bottom:8px;margin-bottom:10px}
table{width:100%;border-collapse:collapse;margin-top:8px} th,td{padding:4px 3px;border-bottom:1px solid #ddd;text-align:left} th{border-bottom:1px solid #111;font-size:${thermal ? "10px" : "12px"}} .r{text-align:right}
.tot{margin-top:8px;margin-left:auto;width:${thermal ? "100%" : "45%"}} .tot div{display:flex;justify-content:space-between;padding:2px 0} .tot .b{font-weight:bold;border-top:1px solid #111;padding-top:4px}
.foot{margin-top:14px;border-top:1px dashed #999;padding-top:6px;font-size:${thermal ? "9px" : "11px"};color:#444;white-space:pre-line}
@media print{body{margin:0}}
</style></head><body>
<div class="head"><div><h1>${esc(settings.name || "STORE")}</h1>${settings.address ? `<div class="muted">${esc(settings.address)}</div>` : ""}${settings.phone ? `<div class="muted">Ph: ${esc(settings.phone)}</div>` : ""}${settings.gstin ? `<div class="muted">GSTIN: ${esc(settings.gstin)}</div>` : ""}</div>
<div style="text-align:right"><strong>TAX INVOICE</strong><div>${esc(sale.invoiceNo)}</div><div class="muted">${esc(sale.createdAt.slice(0, 10))}</div></div></div>
<div class="muted">Customer: <strong>${esc(sale.customerName || "Walk-in")}</strong>${sale.customerPhone ? ` (${esc(sale.customerPhone)})` : ""}</div>
<table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">GST</th><th class="r">Amount</th></tr></thead><tbody>${rowsHtml}</tbody></table>
<div class="tot"><div><span>Subtotal</span><span>${esc(sale.subtotal.toFixed(2))}</span></div><div><span>Discount</span><span>-${esc(sale.discount.toFixed(2))}</span></div><div><span>Tax</span><span>${esc(sale.tax.toFixed(2))}</span></div><div><span>Round off</span><span>${esc(sale.roundOff.toFixed(2))}</span></div><div class="b"><span>Total</span><span>${esc(formatINR(sale.total, { decimals: true }))}</span></div><div><span>Paid</span><span>${esc(sale.paid.toFixed(2))}</span></div><div><span>Due</span><span>${esc(sale.due.toFixed(2))}</span></div></div>
${sale.payments.length ? `<div class="muted" style="margin-top:8px">Payments: ${sale.payments.map((p) => `${esc(p.mode)} ${esc(p.amount.toFixed(2))}`).join(", ")}</div>` : ""}
${settings.invoiceFooter || settings.invoiceTerms ? `<div class="foot">${esc([settings.invoiceFooter, settings.invoiceTerms].filter(Boolean).join("\n"))}</div>` : ""}
${autoPrint ? "<script>window.addEventListener('load',function(){window.print();});</script>" : ""}
</body></html>`;
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (e) {
    return storeApiError(e, "Invoice failed to load");
  }
}
