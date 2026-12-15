"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { createExpense, type ExpenseMode } from "@/lib/os/expenses";

const schema = z.object({
  category: z.string().min(1, "Select a category"),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  date: z.string().optional(),
  mode: z.enum(["cash", "upi", "card", "netbanking", "cheque", "online"]),
  vendor: z.string().optional(),
  notes: z.string().optional(),
  recurringRule: z.string().optional(),
});

export async function createExpenseAction(input: {
  category: string;
  amount: number;
  date?: string;
  mode: string;
  vendor?: string;
  notes?: string;
  recurringRule?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = await requirePermission("billing.collect");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  try {
    await createExpense(user.gymId, user.id, {
      category: parsed.data.category,
      amount: parsed.data.amount,
      date: parsed.data.date ?? "",
      mode: parsed.data.mode as ExpenseMode,
      vendor: parsed.data.vendor,
      notes: parsed.data.notes,
      recurringRule: parsed.data.recurringRule,
    });
    revalidatePath("/owner/expenses");
    revalidatePath("/owner/reports");
    return { ok: true };
  } catch {
    return { ok: false, error: "Expense could not be saved. Please try again" };
  }
}
