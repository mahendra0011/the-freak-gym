import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit, getStoreSettings } from "@/lib/os/store/core";
import { getSale } from "@/lib/os/store/pos";
import { withTenant } from "@/lib/db/client";
import { formatINR } from "@/lib/os/format";

function waPhone(p: string): string {
  const d = p.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
}

/**
 * POST /api/v1/store/sales/[id]/share { channel: "whatsapp" | "sms", phone? }
 * Builds were invoice summary message + deep link (client opens it), audits were share.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.pos");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ channel?: string; phone?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  const channel = parsed.body.channel === "sms" ? "sms" : parsed.body.channel === "whatsapp" ? "whatsapp" : null;
  if (!channel) return apiError(422, "VALIDATION_ERROR", "channel must be whatsapp or sms");
  try {
    const sale = await getSale(ctx.gymId, id);
    if (!sale) return apiError(404, "NOT_FOUND", "Sale not found");
    const phone = (parsed.body.phone || sale.customerPhone || "").trim();
    if (!phone) return apiError(422, "PHONE_REQUIRED", "Customer phone number required");
    const settings = await getStoreSettings(ctx.gymId);
    const lines = sale.items.map((it) => `- ${it.productName} x${it.qty} = ${formatINR(it.lineTotal, { decimals: true })}`).join("\n");
    const message = `${settings.name || "Store"} invoice ${sale.invoiceNo} (${sale.createdAt.slice(0, 10)})\n${lines}\nTotal: ${formatINR(sale.total, { decimals: true })}${sale.due > 0.005 ? `\nDue: ${formatINR(sale.due, { decimals: true })}` : "\nPaid - Thank you!"}`;
    const encoded = encodeURIComponent(message);
    const link = channel === "whatsapp" ? `https://wa.me/${waPhone(phone)}?text=${encoded}` : `sms:${phone}?body=${encoded}`;
    await withTenant(ctx.gymId, (tx) => audit(tx, ctx.gymId, ctx.user.id, "store.sale.share", "sales", id, null, { channel, phone }));
    return okJson({ channel, phone, message, link });
  } catch (e) {
    return storeApiError(e, "Share message ban not paya");
  }
}
