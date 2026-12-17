import { and, eq } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { storeCreditNotes } from "@/lib/db/schema";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit, toNum } from "@/lib/os/store/core";

/** POST /api/v1/store/credit-notes/[id]/cancel — only unused notes can be cancelled. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.sales.refund");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const res = await withTenant(ctx.gymId, async (tx) => {
      const [note] = await tx
        .select()
        .from(storeCreditNotes)
        .where(and(eq(storeCreditNotes.id, id), eq(storeCreditNotes.gymId, ctx.gymId)))
        .limit(1)
        .for("update");
      if (!note) return { error: 404 as const };
      if (note.cancelledAt) return { error: 409 as const, message: "Credit note already cancelled" };
      if (toNum(note.usedAmount) > 0.005) return { error: 409 as const, message: "Partially used credit note cancel cannot be done" };
      await tx
        .update(storeCreditNotes)
        .set({ cancelledAt: new Date(), cancelledBy: ctx.user.id })
        .where(and(eq(storeCreditNotes.id, id), eq(storeCreditNotes.gymId, ctx.gymId)));
      await audit(tx, ctx.gymId, ctx.user.id, "store.credit_note.cancel", "store_credit_notes", id, note, null);
      return { ok: true as const };
    });
    if ("error" in res) {
      return res.error === 404 ? apiError(404, "NOT_FOUND", "Credit note not found") : apiError(409, "CANNOT_CANCEL", res.message ?? "Cannot cancel");
    }
    return okJson({ id, cancelled: true });
  } catch (e) {
    return storeApiError(e, "Credit note could not be cancelled");
  }
}
