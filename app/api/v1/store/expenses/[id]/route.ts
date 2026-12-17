import { and, eq, isNull } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { expenses } from "@/lib/db/schema";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { audit, money } from "@/lib/os/store/core";
import { deleteStoreExpense, type StoreExpenseMode } from "@/lib/os/store/expenses";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/v1/store/expenses/[id] { category?, amount?, date?, mode?, vendor?, notes? } */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.expenses");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ category?: string; amount?: number; date?: string; mode?: StoreExpenseMode; vendor?: string | null; notes?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  const b = parsed.body;
  try {
    const res = await withTenant(ctx.gymId, async (tx) => {
      const [row] = await tx
        .select()
        .from(expenses)
        .where(and(eq(expenses.id, id), eq(expenses.gymId, ctx.gymId), eq(expenses.scope, "store"), isNull(expenses.deletedAt)))
        .limit(1);
      if (!row) return { error: 404 as const };
      const patch: Partial<typeof expenses.$inferInsert> = {};
      if (b.category !== undefined) patch.category = b.category.trim().toLowerCase() || "other";
      if (b.amount !== undefined) {
        if (!(Number(b.amount) > 0)) return { error: 422 as const };
        patch.amount = money(Number(b.amount));
      }
      if (b.date !== undefined) patch.date = b.date;
      if (b.mode !== undefined) patch.mode = b.mode;
      if (b.vendor !== undefined) patch.vendor = b.vendor?.trim() || null;
      if (b.notes !== undefined) patch.notes = b.notes?.trim() || null;
      if (Object.keys(patch).length) {
        await tx.update(expenses).set(patch).where(and(eq(expenses.id, id), eq(expenses.gymId, ctx.gymId)));
        await audit(tx, ctx.gymId, ctx.user.id, "store.expense.update", "expenses", id, row, patch);
      }
      return { ok: true as const };
    });
    if ("error" in res) {
      return res.error === 404 ? apiError(404, "NOT_FOUND", "Expense not found") : apiError(422, "VALIDATION_ERROR", "Invalid amount");
    }
    return okJson({ id });
  } catch (e) {
    return storeApiError(e, "Expense could not be updated");
  }
}

/** DELETE /api/v1/store/expenses/[id] — soft delete. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.expenses");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    await deleteStoreExpense(ctx.gymId, ctx.user.id, id);
    return okJson({ id, deleted: true });
  } catch (e) {
    return storeApiError(e, "Expense could not be deleted");
  }
}
