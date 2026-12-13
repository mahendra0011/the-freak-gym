/** Pure expense types/constants — safe to import from client components. */

export type ExpenseRow = {
  id: string;
  category: string;
  amount: string;
  date: string;
  mode: string;
  vendor: string | null;
  notes: string | null;
  recurringRule: string | null;
};

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Electricity",
  "Salary",
  "Maintenance",
  "Marketing",
  "Supplements purchase",
  "Equipment",
  "Misc",
] as const;
