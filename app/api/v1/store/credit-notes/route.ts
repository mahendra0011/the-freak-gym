import { and, eq, isNull } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { storeCreditNotes, storeCustomers } from "@/lib/db/schema";
import { canDo, isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit, getStoreSettings, money, nextDocNo } from "@/lib/os/store/core";
import { listCreditNotes } from "@/lib/os/store/pos";

/** GET /api/v1/store/credit-notes?customerId=&active=1 */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.pos", "store.reports", "store.sales.refund", "store.dues.collect"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const customerId = sp.get("customerId");
    if (customerId && !isUuid(customerId)) return okJson({ items: [], total: 0 });
    const items = await listCreditNotes(ctx.gymId, { customerId: customerId || undefined, activeOnly: sp.get("active") === "1" });
    return okJson({ items, total: items.length });
  } catch (e) {
    return storeApiError(e, "Credit notes failed to load");
  }
}

/** POST /api/v1/store/credit-notes { customerId, amount, expiresAt?, note? } — manual goodwill issue. */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.sales.refund");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ customerId?: string; amount?: number; expiresAt?: string | null; note?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  const { customerId, amount, expiresAt, note } = parsed.body;
  if (!isUuid(customerId)) return apiError(422, "VALIDATION_ERROR", "customerId required");
  if (!(Number(amount) > 0)) return apiError(422, "VALIDATION_ERROR", "amount must be > 0");
  if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return apiError(422, "VALIDATION_ERROR", "expiresAt must be YYYY-MM-DD");
  try {
    const res = await withTenant(ctx.gymId, async (tx) => {
      const [cust] = await tx
        .select({ id: storeCustomers.id })
        .from(storeCustomers)
        .where(and(eq(storeCustomers.id, customerId), eq(storeCustomers.gymId, ctx.gymId), isNull(storeCustomers.deletedAt)))
        .limit(1);
      if (!cust) return { error: 404 as const };
      const settings = await getStoreSettings(ctx.gymId, tx);
      const creditNoteNo = await nextDocNo(tx, ctx.gymId, "credit_note", settings.prefixCreditNote);
      const [row] = await tx
        .insert(storeCreditNotes)
        .values({
          gymId: ctx.gymId,
          creditNoteNo,
          customerId,
          amount: money(Number(amount)),
          expiresAt: expiresAt || null,
          note: note?.trim() || null,
          createdBy: ctx.user.id,
        })
        .returning({ id: storeCreditNotes.id, creditNoteNo: storeCreditNotes.creditNoteNo });
      await audit(tx, ctx.gymId, ctx.user.id, "store.credit_note.issue", "store_credit_notes", row.id, null, { customerId, amount: Number(amount), creditNoteNo });
      return { row };
    });
    if ("error" in res) return apiError(404, "NOT_FOUND", "Customer not found");
    return okJson(res.row, 201);
  } catch (e) {
    return storeApiError(e, "Credit note could not be issued");
  }
}

void canDo;
