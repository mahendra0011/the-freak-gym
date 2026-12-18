import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { cashBook, expenses } from "@/lib/db/schema";
import { todayIST } from "@/lib/os/membership";
import type { paymentModeEnum } from "@/lib/db/schema";
import { audit, StoreError, toNum } from "./core";

export type StoreExpenseMode = (typeof paymentModeEnum.enumValues)[number];

export const STORE_EXPENSE_CATEGORIES = [
  "rent",
  "electricity",
  "packaging",
  "transport",
  "salary",
  "marketing",
  "maintenance",
  "other",
] as const;

export type StoreExpenseRow = {
  id: string;
  category: string;
  amount: number;
  date: string;
  mode: string;
  vendor: string | null;
  receiptUrl: string | null;
  notes: string | null;
  createdAt: string;
};

export async function listStoreExpenses(
  gymId: string,
  opts: { from?: string; to?: string; category?: string; limit?: number } = {}
): Promise<StoreExpenseRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(expenses.gymId, gymId), eq(expenses.scope, "store"), isNull(expenses.deletedAt)];
    if (opts.from) conds.push(gte(expenses.date, opts.from));
    if (opts.to) conds.push(lte(expenses.date, opts.to));
    if (opts.category) conds.push(eq(expenses.category, opts.category));
    const rows = await tx
      .select()
      .from(expenses)
      .where(and(...conds))
      .orderBy(desc(expenses.date), desc(expenses.createdAt))
      .limit(opts.limit ?? 200);
    return rows.map((r) => ({
      id: r.id,
      category: r.category,
      amount: toNum(r.amount),
      date: r.date,
      mode: String(r.mode),
      vendor: r.vendor,
      receiptUrl: r.receiptUrl,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
    }));
  });
}

export async function createStoreExpense(
  gymId: string,
  actorId: string,
  input: { category: string; amount: number; date?: string; mode: StoreExpenseMode; vendor?: string | null; receiptUrl?: string | null; notes?: string | null }
): Promise<{ id: string }> {
  const amount = Number(input.amount);
  if (!(amount > 0)) throw new StoreError("INVALID_AMOUNT", "Amount must be greater than 0", 422);
  const category = input.category.trim().toLowerCase() || "other";
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(expenses)
      .values({
        gymId,
        category,
        amount: amount.toFixed(2),
        date: input.date || todayIST(),
        mode: input.mode,
        vendor: input.vendor?.trim() || null,
        receiptUrl: input.receiptUrl?.trim() || null,
        notes: input.notes?.trim() || null,
        scope: "store",
        createdBy: actorId,
      })
      .returning({ id: expenses.id });
    if (input.mode === "cash") {
      const today = todayIST();
      const [book] = await tx
        .select()
        .from(cashBook)
        .where(and(eq(cashBook.gymId, gymId), eq(cashBook.date, today)))
        .limit(1);
      if (book) {
        await tx
          .update(cashBook)
          .set({ closing: (toNum(book.closing) - amount).toFixed(2) })
          .where(eq(cashBook.id, book.id));
      } else {
        // Same as the gym expense path: never lose a cash expense from the
        // day's cash-book reconciliation.
        await tx.insert(cashBook).values({
          gymId,
          date: today,
          opening: "0",
          closing: (-amount).toFixed(2),
        });
      }
    }
    await audit(tx, gymId, actorId, "store.expense.create", "expenses", row.id, null, { category, amount });
    return { id: row.id };
  });
}

export async function deleteStoreExpense(gymId: string, actorId: string, id: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, id), eq(expenses.gymId, gymId), eq(expenses.scope, "store"), isNull(expenses.deletedAt)))
      .limit(1);
    if (!row) throw new StoreError("NOT_FOUND", "Expense not found", 404);
    await tx.update(expenses).set({ deletedAt: new Date() }).where(eq(expenses.id, id));
    await audit(tx, gymId, actorId, "store.expense.delete", "expenses", id, row, null);
  });
}

export async function updateStoreExpense(
  gymId: string,
  actorId: string,
  id: string,
  patch: { category?: string; amount?: number; date?: string; mode?: StoreExpenseMode; vendor?: string | null; receiptUrl?: string | null; notes?: string | null }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, id), eq(expenses.gymId, gymId), eq(expenses.scope, "store"), isNull(expenses.deletedAt)))
      .limit(1);
    if (!row) throw new StoreError("NOT_FOUND", "Expense not found", 404);
    const next: Partial<typeof expenses.$inferInsert> = {};
    if (patch.category !== undefined) next.category = patch.category.trim().toLowerCase() || "other";
    if (patch.amount !== undefined) {
      if (!(Number(patch.amount) > 0)) throw new StoreError("INVALID_AMOUNT", "Amount must be greater than 0", 422);
      next.amount = Number(patch.amount).toFixed(2);
    }
    if (patch.date !== undefined) next.date = patch.date;
    if (patch.mode !== undefined) next.mode = patch.mode;
    if (patch.vendor !== undefined) next.vendor = patch.vendor?.trim() || null;
    if (patch.receiptUrl !== undefined) next.receiptUrl = patch.receiptUrl?.trim() || null;
    if (patch.notes !== undefined) next.notes = patch.notes?.trim() || null;
    if (Object.keys(next).length === 0) return;
    await tx.update(expenses).set(next).where(and(eq(expenses.id, id), eq(expenses.gymId, gymId)));
    await audit(tx, gymId, actorId, "store.expense.update", "expenses", id, row, next);
  });
}

export async function storeExpenseSummary(gymId: string, from: string, to: string) {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({ category: expenses.category, total: sql<string>`coalesce(sum(${expenses.amount}), 0)` })
      .from(expenses)
      .where(
        and(
          eq(expenses.gymId, gymId),
          eq(expenses.scope, "store"),
          isNull(expenses.deletedAt),
          gte(expenses.date, from),
          lte(expenses.date, to)
        )
      )
      .groupBy(expenses.category);
    return {
      total: rows.reduce((s, r) => s + toNum(r.total), 0),
      byCategory: rows.map((r) => ({ category: r.category, amount: toNum(r.total) })).sort((a, b) => b.amount - a.amount),
    };
  });
}
