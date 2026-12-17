import { and, eq, isNull } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { purchases } from "@/lib/db/schema";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit } from "@/lib/os/store/core";

/**
 * POST /api/v1/store/purchases/[id]/attachment { url }
 * Upload were file via /api/v1/media/upload first, then attach were returned URL here.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ url?: string }>(req);
  if ("response" in parsed) return parsed.response;
  const url = String(parsed.body.url ?? "").trim();
  if (!/^https?:\/\//i.test(url) && !url.startsWith("/")) return apiError(422, "VALIDATION_ERROR", "Valid url required");
  try {
    const res = await withTenant(ctx.gymId, async (tx) => {
      const [p] = await tx
        .select({ id: purchases.id, attachmentUrl: purchases.attachmentUrl })
        .from(purchases)
        .where(and(eq(purchases.id, id), eq(purchases.gymId, ctx.gymId), isNull(purchases.deletedAt)))
        .limit(1);
      if (!p) return { error: 404 as const };
      await tx.update(purchases).set({ attachmentUrl: url, updatedAt: new Date() }).where(and(eq(purchases.id, id), eq(purchases.gymId, ctx.gymId)));
      await audit(tx, ctx.gymId, ctx.user.id, "store.purchase.attachment", "purchases", id, p, { attachmentUrl: url });
      return { ok: true as const };
    });
    if ("error" in res) return apiError(404, "NOT_FOUND", "Purchase not found");
    return okJson({ id, attachmentUrl: url });
  } catch (e) {
    return storeApiError(e, "Attachment could not be saved");
  }
}
