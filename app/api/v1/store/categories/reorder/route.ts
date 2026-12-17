import { and, eq, isNull } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { storeCategories } from "@/lib/db/schema";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit } from "@/lib/os/store/core";

/** POST /api/v1/store/categories/reorder { items: [{ id, sortOrder, parentId? }] } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ items?: { id?: string; sortOrder?: number; parentId?: string | null }[] }>(req);
  if ("response" in parsed) return parsed.response;
  const items = Array.isArray(parsed.body.items) ? parsed.body.items : [];
  if (!items.length) return apiError(422, "VALIDATION_ERROR", "items[] required");
  try {
    await withTenant(ctx.gymId, async (tx) => {
      for (const it of items) {
        if (!it.id || it.id === it.parentId) continue;
        const patch: Record<string, unknown> = { updatedAt: new Date() };
        if (it.sortOrder !== undefined) patch.sortOrder = Math.trunc(Number(it.sortOrder) || 0);
        if (it.parentId !== undefined) patch.parentId = it.parentId || null;
        await tx
          .update(storeCategories)
          .set(patch)
          .where(and(eq(storeCategories.id, it.id), eq(storeCategories.gymId, ctx.gymId), isNull(storeCategories.deletedAt)));
      }
      await audit(tx, ctx.gymId, ctx.user.id, "store.category.reorder", "store_categories", null, null, { items });
    });
    return okJson({ reordered: items.length });
  } catch (e) {
    return storeApiError(e, "Reorder could not be saved");
  }
}
