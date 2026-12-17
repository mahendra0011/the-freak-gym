import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { todayIST } from "@/lib/os/membership";
import { formatINR } from "@/lib/os/format";
import {
  getDeadStock,
  getDiscountReport,
  getDuesReport,
  getGstReport,
  getLowStock,
  getPayablesReport,
  getPnl,
  getProductReport,
  getReturnsReport,
  getSalesReport,
  getStaffReport,
  getStockValuation,
} from "@/lib/os/store/reports";
import { listPurchases } from "@/lib/os/store/purchases";
import { expiringBatches } from "@/lib/os/store/inventory";
import { listStoreExpenses, storeExpenseSummary } from "@/lib/os/store/expenses";
import { Empty, ModuleHeader, Panel, StatGrid, Table } from "@/components/os/owner/OwnerModule";
import { StatusTag } from "@/components/os/store/kit";

export const metadata: Metadata = { title: "Store Reports" };

const TABS = [
  { id: "pnl", label: "P&L" },
  { id: "sales", label: "Sales" },
  { id: "products", label: "Products" },
  { id: "gst", label: "GST" },
  { id: "dues", label: "Dues" },
  { id: "payables", label: "Payables" },
  { id: "returns", label: "Returns" },
  { id: "discounts", label: "Discounts" },
  { id: "staff", label: "Staff" },
  { id: "stock", label: "Stock valuation" },
  { id: "low", label: "Low stock" },
  { id: "dead", label: "Dead stock" },
  { id: "expenses", label: "Expenses" },
  { id: "purchases", label: "Purchases" },
  { id: "expiry", label: "Expiry" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function monthOf(today: string): string {
  return today.slice(0, 7);
}

function monthBoundsOf(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  return { from: `${month}-01`, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
}

export default async function StoreReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; from?: string; to?: string; month?: string }>;
}) {
  const user = await requirePermission("store.reports");
  const sp = await searchParams;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Store Reports" desc="Sales, GST, P&L, stock aur dues reports." />
        <Panel><Empty title="Reports available nahi hain" hint="Gym account + database configuration zaroori hai." /></Panel>
      </div>
    );
  }
  const gymId = user.gymId;
  const today = todayIST();
  const tab: TabId = (TABS.find((t) => t.id === sp.tab)?.id ?? "pnl") as TabId;
  const isDate = (s?: string) => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));
  const from = isDate(sp.from) ? (sp.from as string) : `${monthOf(today)}-01`;
  const to = isDate(sp.to) ? (sp.to as string) : today;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? (sp.month as string) : monthOf(today);
  const perms = await currentPermissions(user);
  const canProfit = hasPermission({ role: user.role, perms }, "store.profit.view");
  const canCost = hasPermission({ role: user.role, perms }, "store.cost.view");

  const href = (t: TabId, extra?: Record<string, string | undefined>) => {
    const u = new URLSearchParams({ tab: t });
    const merged = t === "gst" ? { month } : { from, to };
    for (const [k, v] of Object.entries({ ...merged, ...extra })) if (v) u.set(k, v);
    return `/owner/store/reports?${u.toString()}`;
  };
  const exportHref = (kind: string, fmt: "csv" | "xlsx" = "xlsx") => {
    const u = new URLSearchParams({ kind, format: fmt, from, to, month });
    return `/api/v1/store/reports/export?${u.toString()}`;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Store Reports"
        desc="Store ka poora hisaab — profitability, GST, product performance, udhaar, payables aur stock. Har report CSV/Excel mein export ho sakti hai."
        action={
          <div className="flex flex-wrap gap-2">
            <a href={exportHref(tab === "stock" ? "stock-valuation" : tab)} className="os-btn os-btn-primary os-btn-sm">
              <Download className="h-3.5 w-3.5" /> Export this report (Excel)
            </a>
            <a href={exportHref(tab === "stock" ? "stock-valuation" : tab, "csv")} className="os-btn os-btn-secondary os-btn-sm">CSV</a>
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={href(t.id)}
            className={`rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
              tab === t.id ? "border-os-accent/50 bg-os-accent-soft text-os-accent" : "border-os-line bg-os-surface text-os-secondary hover:bg-os-raised"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {/* period selector (server form) */}
      <form className="flex flex-wrap items-end gap-2" action="/owner/store/reports">
        <input type="hidden" name="tab" value={tab} />
        {tab === "gst" ? (
          <label className="text-[11px] font-semibold tracking-wide text-os-muted uppercase">
            Month
            <input type="month" name="month" defaultValue={month} className="os-input mt-1 block w-44" />
          </label>
        ) : tab === "dues" || tab === "payables" || tab === "stock" || tab === "low" || tab === "dead" || tab === "expiry" ? null : (
          <>
            <label className="text-[11px] font-semibold tracking-wide text-os-muted uppercase">
              From
              <input type="date" name="from" defaultValue={from} className="os-input mt-1 block w-40" />
            </label>
            <label className="text-[11px] font-semibold tracking-wide text-os-muted uppercase">
              To
              <input type="date" name="to" defaultValue={to} className="os-input mt-1 block w-40" />
            </label>
            <button type="submit" className="os-btn os-btn-secondary os-btn-sm">Apply</button>
            <Link href={href(tab, { from: `${monthOf(today)}-01`, to: today })} className="os-btn os-btn-ghost os-btn-sm">This month</Link>
            <Link href={href(tab, { from: today, to: today })} className="os-btn os-btn-ghost os-btn-sm">Today</Link>
          </>
        )}
        {(tab === "gst" || tab === "pnl" || tab === "sales" || tab === "products" || tab === "returns" || tab === "discounts" || tab === "staff" || tab === "expenses" || tab === "purchases") && (
          <span className="ml-auto text-[11.5px] text-os-muted">
            Period: <span className="font-semibold text-os-text tabular-nums">{tab === "gst" ? `${monthBoundsOf(month).from} → ${monthBoundsOf(month).to}` : `${from} → ${to}`}</span>
          </span>
        )}
      </form>

      {tab === "pnl" && <PnlTab gymId={gymId} from={from} to={to} canProfit={canProfit} />}
      {tab === "sales" && <SalesTab gymId={gymId} from={from} to={to} />}
      {tab === "products" && <ProductsTab gymId={gymId} from={from} to={to} canProfit={canProfit} />}
      {tab === "gst" && <GstTab gymId={gymId} month={month} />}
      {tab === "dues" && <DuesTab gymId={gymId} />}
      {tab === "payables" && <PayablesTab gymId={gymId} />}
      {tab === "returns" && <ReturnsTab gymId={gymId} from={from} to={to} />}
      {tab === "discounts" && <DiscountsTab gymId={gymId} from={from} to={to} />}
      {tab === "staff" && <StaffTab gymId={gymId} from={from} to={to} />}
      {tab === "stock" && <StockTab gymId={gymId} canCost={canCost} />}
      {tab === "low" && <LowStockTab gymId={gymId} />}
      {tab === "dead" && <DeadStockTab gymId={gymId} canCost={canCost} />}
      {tab === "expenses" && <ExpensesTab gymId={gymId} from={from} to={to} />}
      {tab === "purchases" && <PurchasesTab gymId={gymId} from={from} to={to} />}
      {tab === "expiry" && <ExpiryTab gymId={gymId} canCost={canCost} />}
    </div>
  );
}

/* -------------------------------- P&L -------------------------------- */

async function PnlTab({ gymId, from, to, canProfit }: { gymId: string; from: string; to: string; canProfit: boolean }) {
  if (!canProfit) {
    return (
      <Panel title="Profit & Loss">
        <Empty title="Profit & Loss report ke liye permission nahi hai" hint="Owner se store.profit.view permission maango." />
      </Panel>
    );
  }
  const p = await getPnl(gymId, from, to);
  return (
    <>
      <StatGrid
        items={[
          { label: "Net sales (taxable)", value: formatINR(p.netSales), hint: `Gross ${formatINR(p.grossSales)} − returns ${formatINR(p.returns)}` },
          { label: "COGS", value: formatINR(p.cogs), hint: "Cost of goods sold (net of restocked)" },
          { label: "Gross profit", value: formatINR(p.grossProfit), hint: p.netSales > 0 ? `${((p.grossProfit / p.netSales) * 100).toFixed(1)}% margin` : "—" },
          { label: "Net profit", value: formatINR(p.netProfit), hint: `After expenses ${formatINR(p.expenses)}` },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Profit & Loss statement">
          <div className="space-y-2 p-4 text-[12.5px]">
            <Line label="Gross sales (taxable value)" value={p.grossSales} />
            <Line label="Less: sale returns (taxable)" value={-p.returns} />
            <Line label="Net sales" value={p.netSales} strong />
            <Line label="Less: COGS" value={-p.cogs} />
            <Line label="Gross profit" value={p.grossProfit} strong />
            <Line label="Less: store expenses" value={-p.expenses} />
            <Line label="Net profit" value={p.netProfit} strong />
            <div className="border-t border-os-line pt-2">
              <Line label="GST collected (sales tax − return tax)" value={p.taxCollected} muted />
              <Line label="Gross margin" value={p.netSales > 0 ? (p.grossProfit / p.netSales) * 100 : 0} suffix="%" muted />
              <Line label="Net margin" value={p.netSales > 0 ? (p.netProfit / p.netSales) * 100 : 0} suffix="%" muted />
            </div>
          </div>
        </Panel>
        <Panel title="Expenses by category">
          {p.expenseByCategory.length === 0 ? (
            <Empty title="Is period mein koi store expense nahi" hint="Expenses page se add karo." />
          ) : (
            <ul className="divide-y divide-os-line/70">
              {p.expenseByCategory.map((e) => (
                <li key={e.category} className="flex items-center justify-between px-4 py-2.5 text-[12.5px]">
                  <span className="text-os-secondary capitalize">{e.category}</span>
                  <span className="font-semibold text-os-text tabular-nums">{formatINR(e.amount)}</span>
                </li>
              ))}
              <li className="flex items-center justify-between border-t border-os-line px-4 py-2.5 text-[13px] font-bold text-os-text">
                <span>Total</span>
                <span className="tabular-nums">{formatINR(p.expenses)}</span>
              </li>
            </ul>
          )}
        </Panel>
      </div>
      <p className="text-[11px] text-os-muted">
        Note: COGS sale ke waqt ke cost price par calculate hota hai (weighted average). Return hue items ka cost wapas add hota hai. GST collected liability hai, P&L ka part nahi.
      </p>
    </>
  );
}

/* -------------------------------- Sales -------------------------------- */

async function SalesTab({ gymId, from, to }: { gymId: string; from: string; to: string }) {
  const s = await getSalesReport(gymId, from, to);
  return (
    <>
      <StatGrid
        items={[
          { label: "Bills", value: s.bills, hint: `${s.cancelledBills} cancelled (${formatINR(s.cancelledValue)})` },
          { label: "Gross sales", value: formatINR(s.gross), hint: `Discount ${formatINR(s.discount)}` },
          { label: "Net sales", value: formatINR(s.net), hint: `Taxable ${formatINR(s.taxable)} + GST ${formatINR(s.tax)}` },
          { label: "Collected / Due", value: `${formatINR(s.paid)} / ${formatINR(s.due)}`, hint: "Paid vs outstanding in these bills" },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Day-wise sales">
          {s.byDay.length === 0 ? (
            <Empty title="Is period mein koi sale nahi" />
          ) : (
            <Table head={["Date", "Bills", "Discount", "GST", "Net sales"]}>
              {s.byDay.map((d) => (
                <tr key={d.date}>
                  <td className="px-4 py-2 text-os-secondary tabular-nums">{d.date}</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{d.bills}</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(d.discount)}</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(d.tax)}</td>
                  <td className="px-4 py-2 font-semibold tabular-nums text-os-text">{formatINR(d.net)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        <div className="space-y-4">
          <Panel title="Payment mode split">
            {s.byMode.length === 0 ? (
              <Empty title="Koi payment nahi" />
            ) : (
              <ul className="divide-y divide-os-line/70">
                {s.byMode.map((m) => (
                  <li key={m.mode} className="flex items-center justify-between px-4 py-2.5 text-[12.5px]">
                    <span className="text-os-secondary uppercase">{m.mode.replace(/_/g, " ")}</span>
                    <span className="font-semibold text-os-text tabular-nums">{formatINR(m.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Staff-wise sales">
            {s.byStaff.length === 0 ? (
              <Empty title="Koi data nahi" />
            ) : (
              <Table head={["Staff", "Bills", "Net", "Discount", "Commission"]}>
                {s.byStaff.map((st) => (
                  <tr key={st.staffId || st.name}>
                    <td className="px-4 py-2 font-medium text-os-text">{st.name}</td>
                    <td className="px-4 py-2 tabular-nums text-os-secondary">{st.bills}</td>
                    <td className="px-4 py-2 tabular-nums text-os-text">{formatINR(st.net)}</td>
                    <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(st.discount)}</td>
                    <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(st.commission)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

/* ------------------------------- Products ------------------------------- */

async function ProductsTab({ gymId, from, to, canProfit }: { gymId: string; from: string; to: string; canProfit: boolean }) {
  const rows = await getProductReport(gymId, from, to, canProfit);
  const revenue = rows.reduce((s, r) => s + r.revenue, 0);
  return (
    <Panel title={`Product-wise sales (${rows.length})`}>
      {rows.length === 0 ? (
        <Empty title="Is period mein koi product nahi bika" />
      ) : (
        <Table head={["Product", "Qty sold", "Returns", "Revenue", "Taxable", ...(canProfit ? ["COGS", "Profit", "Margin"] : [])]}>
          {rows.map((r) => (
            <tr key={r.productId}>
              <td className="px-4 py-2.5">
                <p className="font-medium text-os-text">{r.name}</p>
                <p className="text-[10.5px] text-os-muted">{r.sku ?? "—"}</p>
              </td>
              <td className="px-4 py-2.5 tabular-nums text-os-text">{r.qty}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.returnsQty || "—"}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.revenue)}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.taxable)}</td>
              {canProfit && (
                <>
                  <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.cogs ?? 0)}</td>
                  <td className={`px-4 py-2.5 font-semibold tabular-nums ${(r.profit ?? 0) >= 0 ? "text-os-success" : "text-os-danger"}`}>{formatINR(r.profit ?? 0)}</td>
                  <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.taxable > 0 ? `${(((r.profit ?? 0) / r.taxable) * 100).toFixed(1)}%` : "—"}</td>
                </>
              )}
            </tr>
          ))}
          <tr className="border-t border-os-line font-semibold">
            <td className="px-4 py-2.5 text-os-text">Total</td>
            <td className="px-4 py-2.5 tabular-nums text-os-text">{rows.reduce((s, r) => s + r.qty, 0)}</td>
            <td className="px-4 py-2.5" />
            <td className="px-4 py-2.5 tabular-nums text-os-text">{formatINR(revenue)}</td>
            <td className="px-4 py-2.5 tabular-nums text-os-text">{formatINR(rows.reduce((s, r) => s + r.taxable, 0))}</td>
            {canProfit && (
              <>
                <td className="px-4 py-2.5 tabular-nums text-os-text">{formatINR(rows.reduce((s, r) => s + (r.cogs ?? 0), 0))}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-text">{formatINR(rows.reduce((s, r) => s + (r.profit ?? 0), 0))}</td>
                <td />
              </>
            )}
          </tr>
        </Table>
      )}
    </Panel>
  );
}

/* --------------------------------- GST --------------------------------- */

async function GstTab({ gymId, month }: { gymId: string; month: string }) {
  const g = await getGstReport(gymId, month);
  return (
    <>
      <StatGrid
        items={[
          { label: "Output tax (sales)", value: formatINR(g.totals.total - g.totals.taxable), hint: `Taxable ${formatINR(g.totals.taxable)}` },
          { label: "Input tax (purchases)", value: formatINR(g.purchaseTotals.total - g.purchaseTotals.taxable), hint: `Taxable ${formatINR(g.purchaseTotals.taxable)}` },
          { label: "Net GST payable (approx)", value: formatINR(g.totals.total - g.totals.taxable - (g.purchaseTotals.total - g.purchaseTotals.taxable)), hint: "Output − Input (before credit note adjustments)" },
          { label: "Period", value: month, hint: `${g.from} → ${g.to}` },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Sales GST by rate (B2C summary)">
          {g.b2c.length === 0 ? (
            <Empty title="Is month mein koi sale nahi" />
          ) : (
            <Table head={["GST %", "Taxable", "CGST", "SGST", "IGST", "Invoice value"]}>
              {g.b2c.map((r) => (
                <tr key={r.gstPercent}>
                  <td className="px-4 py-2 font-semibold text-os-text">{r.gstPercent}%</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.taxable)}</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.cgst)}</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.sgst)}</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.igst)}</td>
                  <td className="px-4 py-2 font-semibold tabular-nums text-os-text">{formatINR(r.total)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        <Panel title="Purchase GST by rate (input credit)">
          {g.purchases.length === 0 ? (
            <Empty title="Is month mein koi purchase nahi" />
          ) : (
            <Table head={["GST %", "Taxable", "CGST", "SGST", "IGST", "Bill value"]}>
              {g.purchases.map((r) => (
                <tr key={r.gstPercent}>
                  <td className="px-4 py-2 font-semibold text-os-text">{r.gstPercent}%</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.taxable)}</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.cgst)}</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.sgst)}</td>
                  <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.igst)}</td>
                  <td className="px-4 py-2 font-semibold tabular-nums text-os-text">{formatINR(r.total)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      </div>
      <Panel title="HSN-wise summary">
        {g.hsn.length === 0 ? (
          <Empty title="Koi HSN data nahi" hint="Products par HSN code set karo taaki GSTR-1 HSN summary ready rahe." />
        ) : (
          <Table head={["HSN", "GST %", "Qty", "Taxable", "CGST", "SGST", "IGST"]}>
            {g.hsn.map((r) => (
              <tr key={`${r.hsnCode}:${r.gstPercent}`}>
                <td className="px-4 py-2 font-medium text-os-text">{r.hsnCode}</td>
                <td className="px-4 py-2 text-os-secondary">{r.gstPercent}%</td>
                <td className="px-4 py-2 tabular-nums text-os-secondary">{r.qty}</td>
                <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.taxable)}</td>
                <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.cgst)}</td>
                <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.sgst)}</td>
                <td className="px-4 py-2 tabular-nums text-os-secondary">{formatINR(r.igst)}</td>
              </tr>
            ))}
          </Table>
        )}
        <p className="px-4 py-3 text-[11px] text-os-muted">
          Ye summary GST return filing ke liye reference hai — apne CA se confirm karo. Composition scheme dealer ke liye invoice par composition note settings se add karo.
        </p>
      </Panel>
    </>
  );
}

/* --------------------------------- Dues --------------------------------- */

async function DuesTab({ gymId }: { gymId: string }) {
  const rows = await getDuesReport(gymId);
  return (
    <Panel title="Customer dues with ageing" action={<Link href="/owner/store/sales/pending" className="text-[11px] font-semibold text-os-accent hover:underline">Collect payments →</Link>}>
      {rows.length === 0 ? (
        <Empty title="Koi pending due nahi 🎉" />
      ) : (
        <Table head={["Customer", "Phone", "Bills", "Due", "Current", "1–30d", "31–60d", "60d+", "Oldest due", "Limit"]}>
          {rows.map((r) => (
            <tr key={r.customerId}>
              <td className="px-4 py-2.5 font-medium text-os-text">{r.name}</td>
              <td className="px-4 py-2.5 text-os-secondary">{r.phone ?? "—"}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.bills}</td>
              <td className="px-4 py-2.5 font-semibold tabular-nums text-os-warning">{formatINR(r.due)}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.current ? formatINR(r.current) : "—"}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.d1_30 ? formatINR(r.d1_30) : "—"}</td>
              <td className={`px-4 py-2.5 tabular-nums ${r.d31_60 ? "font-semibold text-os-warning" : "text-os-secondary"}`}>{r.d31_60 ? formatINR(r.d31_60) : "—"}</td>
              <td className={`px-4 py-2.5 tabular-nums ${r.d60plus ? "font-semibold text-os-danger" : "text-os-secondary"}`}>{r.d60plus ? formatINR(r.d60plus) : "—"}</td>
              <td className="px-4 py-2.5 text-[11px] text-os-secondary tabular-nums">{r.oldestDueDate ?? "—"}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-muted">{r.creditLimit > 0 ? formatINR(r.creditLimit) : "—"}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

/* ------------------------------- Payables ------------------------------- */

async function PayablesTab({ gymId }: { gymId: string }) {
  const rows = await getPayablesReport(gymId);
  return (
    <Panel title="Supplier payables" action={<Link href="/owner/store/suppliers" className="text-[11px] font-semibold text-os-accent hover:underline">Record payments →</Link>}>
      {rows.length === 0 ? (
        <Empty title="Koi supplier payable nahi" />
      ) : (
        <Table head={["Supplier", "Phone", "Bills", "Due", "Advance", "Outstanding", "Oldest bill"]}>
          {rows.map((r) => (
            <tr key={r.supplierId}>
              <td className="px-4 py-2.5 font-medium text-os-text">{r.name}</td>
              <td className="px-4 py-2.5 text-os-secondary">{r.phone ?? "—"}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.bills}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.due)}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.advance)}</td>
              <td className={`px-4 py-2.5 font-semibold tabular-nums ${r.outstanding > 0 ? "text-os-warning" : "text-os-success"}`}>{formatINR(r.outstanding)}</td>
              <td className="px-4 py-2.5 text-[11px] text-os-secondary tabular-nums">{r.oldestDate ?? "—"}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

/* ------------------------------- Returns ------------------------------- */

async function ReturnsTab({ gymId, from, to }: { gymId: string; from: string; to: string }) {
  const rows = await getReturnsReport(gymId, from, to);
  return (
    <Panel title="Returns by refund mode" action={<Link href="/owner/store/sales/returns" className="text-[11px] font-semibold text-os-accent hover:underline">All returns →</Link>}>
      {rows.length === 0 ? (
        <Empty title="Is period mein koi return nahi" />
      ) : (
        <Table head={["Refund mode", "Returns", "Return value", "Refunded", "Adjusted vs due"]}>
          {rows.map((r) => (
            <tr key={r.mode}>
              <td className="px-4 py-2.5 font-medium text-os-text uppercase">{r.mode.replace(/_/g, " ")}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.returns}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-text">{formatINR(r.total)}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.refunded)}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.restored)}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

/* ------------------------------ Discounts ------------------------------ */

async function DiscountsTab({ gymId, from, to }: { gymId: string; from: string; to: string }) {
  const rows = await getDiscountReport(gymId, from, to);
  return (
    <Panel title="Discounts by staff">
      <p className="border-b border-os-line px-4 py-2.5 text-[11.5px] text-os-muted">Discount leakage kaunse staff se ho raha hai aur kitne bills par manager approval laga.</p>
      {rows.length === 0 ? (
        <Empty title="Is period mein koi sale nahi" />
      ) : (
        <Table head={["Staff", "Bills", "Total discount", "Discount %", "Net sales", "Manager approvals"]}>
          {rows.map((r) => (
            <tr key={r.staffId || r.name}>
              <td className="px-4 py-2.5 font-medium text-os-text">{r.name}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.bills}</td>
              <td className="px-4 py-2.5 font-semibold tabular-nums text-os-text">{formatINR(r.discount)}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.discountPct}%</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.net)}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.approvals}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

/* -------------------------------- Staff -------------------------------- */

async function StaffTab({ gymId, from, to }: { gymId: string; from: string; to: string }) {
  const rows = await getStaffReport(gymId, from, to);
  return (
    <Panel title="Staff performance">
      {rows.length === 0 ? (
        <Empty title="Is period mein koi sale nahi" />
      ) : (
        <Table head={["Staff", "Bills", "Sales", "Discount given", "Commission earned"]}>
          {rows.map((r) => (
            <tr key={r.staffId || r.name}>
              <td className="px-4 py-2.5 font-medium text-os-text">{r.name}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.bills}</td>
              <td className="px-4 py-2.5 font-semibold tabular-nums text-os-text">{formatINR(r.sales)}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.discount)}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.commission)}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

/* ------------------------------- Stock ------------------------------- */

async function StockTab({ gymId, canCost }: { gymId: string; canCost: boolean }) {
  const v = await getStockValuation(gymId, canCost);
  return (
    <>
      <StatGrid
        items={[
          { label: "Products with stock", value: v.items.filter((i) => i.stock > 0).length, hint: `${v.items.length} total SKUs` },
          { label: "Selling value", value: formatINR(v.totalSellingValue), hint: "Stock × selling price" },
          ...(canCost ? [{ label: "Cost value", value: formatINR(v.totalCostValue ?? 0), hint: "Stock × cost" }] : []),
          { label: "Potential margin", value: canCost ? formatINR(v.totalSellingValue - (v.totalCostValue ?? 0)) : "—", hint: canCost ? "Selling − cost" : "Cost permission nahi hai" },
        ]}
      />
      <Panel title="Stock valuation">
        {v.items.length === 0 ? (
          <Empty title="Koi product nahi" />
        ) : (
          <Table head={["Product", "Category", "Stock", "Reorder", ...(canCost ? ["Cost", "Cost value"] : []), "Selling value", "Status"]}>
            {v.items.map((i) => (
              <tr key={i.productId}>
                <td className="px-4 py-2.5">
                  <p className="font-medium text-os-text">{i.name}</p>
                  <p className="text-[10.5px] text-os-muted">{i.sku ?? "—"}</p>
                </td>
                <td className="px-4 py-2.5 text-os-secondary">{i.categoryName ?? "—"}</td>
                <td className="px-4 py-2.5 font-semibold tabular-nums text-os-text">{i.stock} {i.unit}</td>
                <td className="px-4 py-2.5 tabular-nums text-os-secondary">{i.reorderLevel}</td>
                {canCost && (
                  <>
                    <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(i.cost ?? 0, { decimals: true })}</td>
                    <td className="px-4 py-2.5 tabular-nums text-os-text">{formatINR(i.stockValueCost ?? 0)}</td>
                  </>
                )}
                <td className="px-4 py-2.5 tabular-nums text-os-text">{formatINR(i.stockValueSelling)}</td>
                <td className="px-4 py-2.5">{i.stock <= 0 ? <StatusTag status="out" /> : i.low ? <StatusTag status="low" /> : <StatusTag status="ok" />}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}

async function LowStockTab({ gymId }: { gymId: string }) {
  const rows = await getLowStock(gymId);
  return (
    <Panel title="Low stock / reorder list" action={<Link href="/owner/store/purchases/orders" className="text-[11px] font-semibold text-os-accent hover:underline">Create purchase order →</Link>}>
      {rows.length === 0 ? (
        <Empty title="Sab stock reorder level se upar hai 👍" />
      ) : (
        <Table head={["Product", "SKU", "Stock", "Reorder level", "Shortage"]}>
          {rows.map((r) => (
            <tr key={r.productId}>
              <td className="px-4 py-2.5 font-medium text-os-text">{r.name}</td>
              <td className="px-4 py-2.5 text-os-secondary">{r.sku ?? "—"}</td>
              <td className={`px-4 py-2.5 font-semibold tabular-nums ${r.stock <= 0 ? "text-os-danger" : "text-os-warning"}`}>{r.stock}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.reorderLevel}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-text">{r.shortage}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

async function DeadStockTab({ gymId, canCost }: { gymId: string; canCost: boolean }) {
  const rows = await getDeadStock(gymId, 60);
  return (
    <Panel title="Dead stock (no sale in 60+ days)">
      <p className="border-b border-os-line px-4 py-2.5 text-[11.5px] text-os-muted">Ye stock paisa fasa ke rakha hai — discount sale ya bundle offer se clear karo.</p>
      {rows.length === 0 ? (
        <Empty title="Koi dead stock nahi 👍" />
      ) : (
        <Table head={["Product", "Stock", ...(canCost ? ["Cost / unit", "Blocked value"] : [])]}>
          {rows.map((r) => (
            <tr key={r.productId}>
              <td className="px-4 py-2.5 font-medium text-os-text">{r.name}</td>
              <td className="px-4 py-2.5 font-semibold tabular-nums text-os-text">{r.stock}</td>
              {canCost && (
                <>
                  <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.cost, { decimals: true })}</td>
                  <td className="px-4 py-2.5 font-semibold tabular-nums text-os-warning">{formatINR(r.valueBlocked)}</td>
                </>
              )}
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

async function ExpiryTab({ gymId, canCost }: { gymId: string; canCost: boolean }) {
  const rows = await expiringBatches(gymId, 90);
  const expired = rows.filter((r) => r.expired);
  const value = rows.reduce((s, r) => s + r.qtyAvailable * r.costPrice, 0);
  return (
    <Panel
      title="Expiry report (next 90 days)"
      action={
        <span className="text-[11px] text-os-muted">
          {expired.length} expired · {rows.length - expired.length} near expiry{canCost ? ` · value ${formatINR(value)}` : ""}
        </span>
      }
    >
      {rows.length === 0 ? (
        <Empty title="Agle 90 din mein koi batch expire nahi ho raha 👍" />
      ) : (
        <Table head={["Product", "Batch", "Expiry", "Qty", ...(canCost ? ["Value"] : []), "Status"]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-2.5 font-medium text-os-text">{r.productName}</td>
              <td className="px-4 py-2.5 text-os-secondary">{r.batchNo ?? "—"}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.expiryDate}</td>
              <td className="px-4 py-2.5 tabular-nums text-os-secondary">{r.qtyAvailable}</td>
              {canCost && <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(r.qtyAvailable * r.costPrice)}</td>}
              <td className="px-4 py-2.5">
                {r.expired ? (
                  <StatusTag status="expired" />
                ) : (
                  <span className={`text-[11px] font-semibold ${r.daysLeft <= 30 ? "text-os-warning" : "text-os-muted"}`}>{r.daysLeft}d left</span>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

async function ExpensesTab({ gymId, from, to }: { gymId: string; from: string; to: string }) {
  const [rows, summary] = await Promise.all([
    listStoreExpenses(gymId, { from, to, limit: 500 }),
    storeExpenseSummary(gymId, from, to),
  ]);
  const total = summary.total;
  return (
    <Panel
      title={`Store expenses${summary.byCategory.length ? ` (${formatINR(total)})` : ""}`}
      action={<Link href="/owner/store/expenses" className="text-[11px] font-semibold text-os-accent hover:underline">Manage expenses →</Link>}
    >
      {summary.byCategory.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-os-line px-4 py-3">
          {summary.byCategory.map((c) => (
            <span key={c.category} className="rounded-full border border-os-line bg-os-raised px-2.5 py-1 text-[11px] text-os-secondary">
              {c.category.replace(/_/g, " ")} · <span className="font-semibold text-os-text">{formatINR(c.amount)}</span>
            </span>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        <Empty title="Is period mein koi store expense nahi" hint="Expenses page se rent, salary, packaging etc. record karo." />
      ) : (
        <Table head={["Date", "Category", "Vendor", "Mode", "Notes", "Amount"]}>
          {rows.map((e) => (
            <tr key={e.id}>
              <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{e.date}</td>
              <td className="px-4 py-2.5 font-medium text-os-text capitalize">{e.category.replace(/_/g, " ")}</td>
              <td className="px-4 py-2.5 text-os-secondary">{e.vendor ?? "—"}</td>
              <td className="px-4 py-2.5 text-[11px] text-os-secondary uppercase">{e.mode}</td>
              <td className="px-4 py-2.5 text-[11.5px] text-os-muted">{e.notes ?? "—"}</td>
              <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-os-text">{formatINR(e.amount)}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

async function PurchasesTab({ gymId, from, to }: { gymId: string; from: string; to: string }) {
  const rows = await listPurchases(gymId, { from, to, limit: 500 });
  const total = rows.reduce((s, r) => s + r.total, 0);
  const due = rows.reduce((s, r) => s + r.due, 0);
  return (
    <Panel
      title="Purchases"
      action={<Link href="/owner/store/purchases" className="text-[11px] font-semibold text-os-accent hover:underline">All purchases →</Link>}
    >
      <div className="flex flex-wrap gap-4 border-b border-os-line px-4 py-2.5 text-[11.5px] text-os-secondary">
        <span>{rows.length} bills</span>
        <span>Total <span className="font-semibold text-os-text">{formatINR(total)}</span></span>
        <span>Due <span className="font-semibold text-os-warning">{formatINR(due)}</span></span>
      </div>
      {rows.length === 0 ? (
        <Empty title="Is period mein koi purchase nahi" hint="Purchases page se supplier bill entry karo." />
      ) : (
        <Table head={["Purchase no", "Supplier", "Date", "Status", "Items", "Total", "Due"]}>
          {rows.map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-2.5 font-medium text-os-text">
                <Link href={`/owner/store/purchases/${p.id}`} className="hover:text-os-accent hover:underline">{p.purchaseNo}</Link>
              </td>
              <td className="px-4 py-2.5 text-os-secondary">{p.supplierName}</td>
              <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{p.purchaseDate}</td>
              <td className="px-4 py-2.5"><StatusTag status={p.status} /></td>
              <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{p.itemCount}</td>
              <td className="px-4 py-2.5 text-right tabular-nums text-os-text">{formatINR(p.total)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums text-os-warning">{p.due > 0.005 ? formatINR(p.due) : "—"}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

function Line({ label, value, strong, muted, suffix }: { label: string; value: number; strong?: boolean; muted?: boolean; suffix?: string }) {
  const text = suffix === "%" ? `${value.toFixed(1)}%` : formatINR(value);
  return (
    <div className={`flex items-center justify-between ${strong ? "text-[13.5px] font-bold text-os-text" : muted ? "text-[11.5px] text-os-muted" : "text-os-secondary"}`}>
      <span>{label}</span>
      <span className="tabular-nums">{text}</span>
    </div>
  );
}
