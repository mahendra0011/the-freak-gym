import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { expenseSummary, listExpenses, type ExpenseRow } from "@/lib/os/expenses";
import ExpensePanel from "@/components/os/expenses/ExpensePanel";

export const metadata: Metadata = { title: "Expenses" };

const DEMO: ExpenseRow[] = [
  { id: "demo-exp-1", category: "Rent", amount: "45000.00", date: "2026-12-01", mode: "upi", vendor: "Malhotra Compound", notes: null, recurringRule: "monthly" },
  { id: "demo-exp-2", category: "Electricity", amount: "8200.00", date: "2026-12-05", mode: "upi", vendor: "MPEB", notes: null, recurringRule: "monthly" },
  { id: "demo-exp-3", category: "Salary", amount: "28000.00", date: "2026-12-07", mode: "cash", vendor: "Staff", notes: null, recurringRule: "monthly" },
  { id: "demo-exp-4", category: "Maintenance", amount: "4500.00", date: "2026-12-10", mode: "cash", vendor: "AC service", notes: "Filter change", recurringRule: null },
  { id: "demo-exp-5", category: "Marketing", amount: "6000.00", date: "2026-12-11", mode: "card", vendor: "Meta Ads", notes: null, recurringRule: null },
];

export default async function ExpensesPage() {
  const user = await requirePermission("reports.revenue");

  let expenses = DEMO;
  let monthTotal = 93700;
  let byCategory = [
    { category: "Rent", amount: 45000 },
    { category: "Salary", amount: 28000 },
    { category: "Electricity", amount: 8200 },
    { category: "Marketing", amount: 6000 },
    { category: "Maintenance", amount: 4500 },
  ];
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    expenses = [];
    monthTotal = 0;
    byCategory = [];
    try {
      const [rows, summary] = await Promise.all([listExpenses(user.gymId), expenseSummary(user.gymId)]);
      expenses = rows;
      monthTotal = summary.monthTotal;
      byCategory = summary.byCategory;
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <ExpensePanel expenses={expenses} monthTotal={monthTotal} byCategory={byCategory} demo={demo} />
    </div>
  );
}
