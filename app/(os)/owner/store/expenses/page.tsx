import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listStoreExpenses, STORE_EXPENSE_CATEGORIES, storeExpenseSummary } from "@/lib/os/store/expenses";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid } from "@/components/os/owner/OwnerModule";
import ExpensesBoard from "@/components/os/store/ExpensesBoard";

export const metadata: Metadata = { title: "Store Expenses" };

const CATEGORY_LABELS: Record<string, string> = {
  rent: "Rent / shop share",
  electricity: "Electricity",
  packaging: "Packaging",
  transport: "Transport / delivery",
  salary: "Salary / commission",
  marketing: "Marketing",
  maintenance: "Maintenance",
  other: "Other",
};

export default async function StoreExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const user = await requirePermission("store.expenses");
  const sp = await searchParams;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Store Expenses" desc="Store ke operational expenses." />
        <Panel><Empty title="Expenses available nahi hain" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const now = new Date();
  const defaultMonth = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(now);
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? (sp.month as string) : defaultMonth;
  const [y, m] = month.split("-").map(Number);
  const from = `${month}-01`;
  const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const monthLabel = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

  const [expenses, summary] = await Promise.all([
    listStoreExpenses(user.gymId, { from, to, limit: 300 }),
    storeExpenseSummary(user.gymId, from, to),
  ]);
  const top = summary.byCategory[0];
  const categories = STORE_EXPENSE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] ?? c }));

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Store Expenses"
        desc="Store ke apne expenses — packaging, shop rent share, electricity, delivery etc. Ye gym expenses se alag rehte hain aur P&L mein store expenses ke roop mein count hote hain."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/reports?tab=pnl" className="os-btn os-btn-secondary os-btn-sm">Store P&L</Link>
            <a href={`/api/v1/store/reports/export?kind=expenses&format=csv&from=${from}&to=${to}`} className="os-btn os-btn-secondary os-btn-sm">CSV</a>
          </div>
        }
      />

      <form className="flex flex-wrap items-end gap-2" action="/owner/store/expenses">
        <label className="text-[11px] font-semibold tracking-wide text-os-muted uppercase">
          Month
          <input type="month" name="month" defaultValue={month} className="os-input mt-1 block w-44" />
        </label>
        <button type="submit" className="os-btn os-btn-secondary os-btn-sm">Show</button>
        <Link href="/owner/store/expenses" className="os-btn os-btn-ghost os-btn-sm">This month</Link>
      </form>

      <StatGrid
        items={[
          { label: "Month expenses", value: formatINR(summary.total), hint: `${expenses.length} entries · ${monthLabel}` },
          { label: "Biggest category", value: top ? (CATEGORY_LABELS[top.category] ?? top.category) : "—", hint: top ? formatINR(top.amount) : "No expenses" },
          { label: "Categories used", value: summary.byCategory.length, hint: `of ${STORE_EXPENSE_CATEGORIES.length}` },
          { label: "Average / entry", value: expenses.length ? formatINR(summary.total / expenses.length) : formatINR(0) },
        ]}
      />

      {summary.byCategory.length > 0 && (
        <Panel title="Category breakdown">
          <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4">
            {summary.byCategory.map((c) => (
              <div key={c.category} className="rounded-xl border border-os-line bg-os-surface-inset/40 px-3 py-2.5">
                <p className="text-[11px] text-os-muted capitalize">{CATEGORY_LABELS[c.category] ?? c.category}</p>
                <p className="mt-0.5 text-[15px] font-semibold text-os-text tabular-nums">{formatINR(c.amount)}</p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-os-raised">
                  <div className="h-full rounded-full bg-os-accent/70" style={{ width: `${summary.total > 0 ? Math.max(2, (c.amount / summary.total) * 100) : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <ExpensesBoard expenses={expenses} categories={categories} monthLabel={monthLabel} />
    </div>
  );
}
