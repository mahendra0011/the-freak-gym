import { apiError } from "@/lib/auth/guard";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createStoreExpense, listStoreExpenses, type StoreExpenseMode } from "@/lib/os/store/expenses";
import { monthBounds } from "@/lib/os/store/reports";

/** GET /api/v1/store/expenses?month=YYYY-MM&from=&to=&category= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.expenses", "store.reports"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const month = sp.get("month");
    const mb = month ? monthBounds(month) : null;
    const rows = await listStoreExpenses(ctx.gymId, {
      from: sp.get("from") || mb?.from || undefined,
      to: sp.get("to") || mb?.to || undefined,
      category: sp.get("category") || undefined,
      limit: Math.min(1000, Math.max(1, Number(sp.get("limit") ?? 300) || 300)),
    });
    return okJson({ items: rows, total: rows.length, totalAmount: rows.reduce((s, r) => s + r.amount, 0) });
  } catch (e) {
    return storeApiError(e, "Expenses failed to load");
  }
}

/** POST /api/v1/store/expenses { category, amount, date?, mode, vendor?, notes? } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.expenses");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ category?: string; amount?: number; date?: string; mode?: StoreExpenseMode; vendor?: string | null; notes?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  const b = parsed.body;
  if (!b.category?.trim()) return apiError(422, "VALIDATION_ERROR", "category required");
  if (!(Number(b.amount) > 0)) return apiError(422, "VALIDATION_ERROR", "amount must be > 0");
  if (!b.mode) return apiError(422, "VALIDATION_ERROR", "mode required");
  try {
    const res = await createStoreExpense(ctx.gymId, ctx.user.id, {
      category: b.category,
      amount: Number(b.amount),
      date: b.date,
      mode: b.mode,
      vendor: b.vendor ?? null,
      notes: b.notes ?? null,
    });
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Expense could not be saved");
  }
}
