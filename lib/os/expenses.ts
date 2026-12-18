import { asc, desc, gte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { cashBook, expenses } from "@/lib/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import type { paymentModeEnum } from "@/lib/db/schema";
import { todayIST } from "./membership";

export type ExpenseMode = (typeof paymentModeEnum.enumValues)[number];

import type { ExpenseRow } from "./expense-types";

export type { ExpenseRow };
export { EXPENSE_CATEGORIES } from "./expense-types";

export async function listExpenses(gymId: string): Promise<ExpenseRow[]> {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: expenses.id,
        category: expenses.category,
        amount: expenses.amount,
        date: expenses.date,
        mode: expenses.mode,
        vendor: expenses.vendor,
        notes: expenses.notes,
        recurringRule: expenses.recurringRule,
      })
      .from(expenses)
      .where(and(eq(expenses.gymId, gymId), eq(expenses.scope, "gym"), isNull(expenses.deletedAt)))
      .orderBy(desc(expenses.date), desc(expenses.createdAt))
      .limit(60);
  });
}

export async function expenseSummary(gymId: string) {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    const monthStart = `${today.slice(0, 7)}-01`;

    // One grouped query serves both the month total and the category split.
    const byCategory = await tx
      .select({
        category: expenses.category,
        v: sql<string>`coalesce(sum(${expenses.amount}), 0)::text`,
      })
      .from(expenses)
      .where(and(eq(expenses.gymId, gymId), eq(expenses.scope, "gym"), isNull(expenses.deletedAt), gte(expenses.date, monthStart)))
      .groupBy(expenses.category)
      .orderBy(asc(expenses.category));

    return {
      monthTotal: byCategory.reduce((s, r) => s + Number(r.v), 0),
      byCategory: byCategory.map((r) => ({ category: r.category, amount: Number(r.v) })),
    };
  });
}

export async function createExpense(
  gymId: string,
  staffId: string,
  input: {
    category: string;
    amount: number;
    date: string;
    mode: ExpenseMode;
    vendor?: string;
    notes?: string;
    recurringRule?: string;
  }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    if (!(input.amount > 0)) throw new Error("Amount must be greater than 0");
    const [row] = await tx
      .insert(expenses)
      .values({
        gymId,
        category: input.category,
        amount: input.amount.toFixed(2),
        date: input.date || todayIST(),
        mode: input.mode,
        vendor: input.vendor || null,
        notes: input.notes || null,
        recurringRule: input.recurringRule || null,
        createdBy: staffId,
      })
      .returning({ id: expenses.id });

    // Cash expenses reduce today's cash book (B11).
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
          .set({ closing: (Number(book.closing) - input.amount).toFixed(2) })
          .where(eq(cashBook.id, book.id));
      } else {
        // Mirror recordPayment: create today's book so the expense is not
        // lost from the day's cash reconciliation.
        await tx.insert(cashBook).values({
          gymId,
          date: today,
          opening: "0",
          closing: (-input.amount).toFixed(2),
        });
      }
    }

    return { id: row.id };
  });
}
