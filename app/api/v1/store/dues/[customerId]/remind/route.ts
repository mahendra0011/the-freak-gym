import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit, getStoreSettings } from "@/lib/os/store/core";
import { getDuesReport } from "@/lib/os/store/reports";
import { withTenant } from "@/lib/db/client";
import { formatINR } from "@/lib/os/format";

function waPhone(p: string): string {
  const d = p.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
}

/**
 * POST /api/v1/store/dues/[customerId]/remind { channel: "whatsapp" | "sms" }
 * Builds a payment-reminder message + deep link (rate-limited per customer).
 */
export async function POST(req: Request, { params }: { params: Promise<{ customerId: string }> }) {
  const ctx = await storeApiGuard("store.dues.collect");
  if ("response" in ctx) return ctx.response;
  const { customerId } = await params;
  if (!isUuid(customerId)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ channel?: string }>(req);
  if ("response" in parsed) return parsed.response;
  const channel = parsed.body.channel === "sms" ? "sms" : "whatsapp";
  try {
    const rows = await getDuesReport(ctx.gymId);
    const row = rows.find((r) => r.customerId === customerId);
    if (!row) return apiError(404, "NOT_FOUND", "Customer due not found");
    if (!row.phone) return apiError(422, "PHONE_REQUIRED", "Customer does not have a phone number saved");
    const [settings] = await Promise.all([getStoreSettings(ctx.gymId)]);
    const message = `Hello ${row.name}, ${settings.name || "Store"} - your outstanding is ${formatINR(row.due, { decimals: true })}${row.oldestDueDate ? ` (oldest bill: ${row.oldestDueDate})` : ""}. Please clear the payment. Thank you!`;
    const encoded = encodeURIComponent(message);
    const link = channel === "whatsapp" ? `https://wa.me/${waPhone(row.phone)}?text=${encoded}` : `sms:${row.phone}?body=${encoded}`;
    await withTenant(ctx.gymId, (tx) => audit(tx, ctx.gymId, ctx.user.id, "store.dues.remind", "store_customers", customerId, null, { channel, due: row.due }));
    return okJson({ customerId, channel, phone: row.phone, due: row.due, message, link });
  } catch (e) {
    return storeApiError(e, "Reminder ban not paya");
  }
}
