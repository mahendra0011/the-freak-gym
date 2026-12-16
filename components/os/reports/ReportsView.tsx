"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  FileText,
  IndianRupee,
  MessageCircle,
  Target,
  TrendingUp,
  Users,
  UserPlus,
  UserX,
  Wallet,
} from "lucide-react";
import { formatDateIST, formatINR } from "@/lib/os/format";
import type { ReportsData, ReportsFilter } from "@/lib/os/reports";
import { cn } from "@/lib/utils";
import PageHeader from "@/components/os/PageHeader";
import StatCard from "@/components/os/StatCard";
import { TrendArea, TrendBars } from "@/components/os/charts";
import ReportsFilters from "./ReportsFilters";
import ReportsCardsTabs from "./ReportsCardsTabs";
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

const CARD = "rounded-2xl border border-os-line bg-os-surface";
const CARD_TITLE =
  "text-[11px] font-semibold tracking-[0.16em] text-os-muted uppercase";
const CARD_HEAD =
  "flex items-start justify-between gap-3 border-b border-os-line px-5 py-4";
const MUTED = "text-[11px] text-os-muted";

const MODE_COLORS = [
  "var(--os-accent)",
  "var(--os-success)",
  "var(--os-warning)",
  "var(--os-accent-2)",
  "var(--os-danger)",
];

const PIE_SLICES = [
  "bg-os-accent",
  "bg-os-success",
  "bg-os-warning",
  "bg-os-accent-2",
  "bg-os-danger",
];

function hourLabel(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}–${h12 + 1} ${suffix}`;
}

export default function ReportsView({
  data,
  filter = {},
  demo = false,
}: {
  data: ReportsData;
  filter?: ReportsFilter;
  demo?: boolean;
}) {
  const [trendRange, setTrendRange] = useState<"week" | "quarter" | "6m" | "year">("year");
  const [collectionView, setCollectionView] = useState<"chart" | "table">("chart");
  const [regView, setRegView] = useState<"chart" | "table">("chart");
  const [expView, setExpView] = useState<"chart" | "table">("chart");

  const trend12 = data.trend12 ?? data.trend.map((t) => ({ ...t, registrations: 0, expired: 0 }));
  const rangeCount =
    trendRange === "week" ? 1 : trendRange === "quarter" ? 3 : trendRange === "6m" ? 6 : 12;
  const rangedTrend = trend12.slice(-rangeCount).map((t) => ({
    ...t,
    shortLabel: /^\d{4}-\d{2}$/.test(t.label)
      ? new Date(`${t.label}-01T00:00:00`).toLocaleDateString("en-US", {
          month: "short",
          year: "2-digit",
        }).replace(" ", "-")
      : t.label,
  }));

  const kpis = [
    { label: "Today's collection", value: formatINR(data.collectionToday), icon: IndianRupee, accent: "text-os-success" },
    { label: `Collection (${data.periodLabel})`, value: formatINR(data.collectionMonth), icon: TrendingUp, accent: "text-os-accent" },
    { label: `Expenses (${data.periodLabel})`, value: formatINR(data.expensesMonth), icon: Wallet, accent: "text-os-danger" },
    { label: `Profit (${data.periodLabel})`, value: formatINR(data.profitMonth), icon: IndianRupee, accent: data.profitMonth >= 0 ? "text-os-success" : "text-os-danger" },
    { label: "Active members", value: String(data.activeMembers), icon: Users, accent: "text-os-accent" },
    { label: `New joins (${data.periodLabel})`, value: String(data.newJoinsMonth), icon: UserPlus, accent: "text-os-accent" },
    { label: "Dues pending", value: formatINR(data.duesPending), icon: AlertTriangle, accent: "text-os-warning" },
    { label: "Lead conversion", value: `${data.leadConversion}%`, icon: Target, accent: "text-os-success" },
  ];

  const exportHref = (kind: string) => {
    const sp = new URLSearchParams({ kind });
    if (filter.period) sp.set("period", filter.period);
    if (data.fromDate) sp.set("from", data.fromDate);
    if (data.toDate) sp.set("to", data.toDate);
    if (filter.mode) sp.set("mode", filter.mode);
    if (filter.dueWindow) sp.set("dueWindow", filter.dueWindow);
    if (filter.planId) sp.set("planId", filter.planId);
    if (filter.branchId) sp.set("branchId", filter.branchId);
    return `/api/v1/reports/export?${sp.toString()}`;
  };

  const dueWindowLabel =
    filter.dueWindow === "7d"
      ? "next 7 days"
      : filter.dueWindow === "30d"
        ? "next 30 days"
        : filter.dueWindow === "expired"
          ? "expired"
          : "next 14 days";

  const expTotal = data.expenseByCategory.reduce((s, e) => s + e.amount, 0) || 1;
  const maxPlanRev = Math.max(1, ...data.planBreakdown.map((p) => p.revenue));
  const totalStatusCount = data.memberStatusBreakdown.reduce((s, m) => s + m.count, 0) || 1;

  const waHref = (phone: string | null, text: string) => {
    const digits = (phone ?? "").replace(/\D/g, "");
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    return normalized
      ? `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
      : null;
  };

  const trend = data.trend;
  const trendTotal = trend.reduce((s, t) => s + t.amount, 0);
  const bestMonth = trend.reduce(
    (best, t) => (t.amount > best.amount ? t : best),
    trend[0] ?? { label: "", amount: 0 }
  );
  const monthlyAvg = Math.round(trendTotal / Math.max(1, trend.length));
  const last = trend[trend.length - 1]?.amount ?? 0;
  const prev = trend[trend.length - 2]?.amount ?? 0;
  const momGrowth = prev > 0 ? Math.round(((last - prev) / prev) * 100) : 0;

  const modeTotal = data.byMode.reduce((s, m) => s + m.amount, 0);

  // Donut gradient stops built from shares.
  const modeShares = data.byMode.map((m) =>
    modeTotal > 0 ? (m.amount / modeTotal) * 100 : 0
  );
  const donutStops = modeShares.map((share, i) => {
    const start = modeShares.slice(0, i).reduce((s, v) => s + v, 0);
    return `${MODE_COLORS[i % MODE_COLORS.length]} ${start}% ${start + share}%`;
  });
  const donut = donutStops.length
    ? `conic-gradient(${donutStops.join(",")})`
    : "conic-gradient(var(--os-surface-inset) 0% 100%)";

  const sourceTotal = data.sourceBreakdown.reduce((s, r) => s + r.joins, 0) || 1;
  const maxSource = Math.max(1, ...data.sourceBreakdown.map((r) => r.joins));

  const heatMax = Math.max(1, ...data.heatmap.map((h) => h.count));
  const heatCell = (day: string, hour: number) => {
    const row = data.heatmap.find((h) => h.day === day && h.hour === hour);
    return row ? row.count / heatMax : 0;
  };

  const weekday = DAYS.map((day) => ({
    label: day,
    count: data.heatmap.filter((h) => h.day === day).reduce((s, h) => s + h.count, 0),
  }));
  const busiest = [...data.heatmap].sort((a, b) => b.count - a.count).slice(0, 4);
  const busiestDay = weekday.reduce((a, b) => (b.count > a.count ? b : a), weekday[0]);
  const quietestDay = weekday
    .filter((d) => d.count > 0)
    .reduce((a, b) => (b.count < a.count ? b : a), weekday[0]);
  const hourTotals = HOURS.map((hour) => ({
    hour,
    count: data.heatmap.filter((h) => h.hour === hour).reduce((s, h) => s + h.count, 0),
  }));
  const busiestHour = hourTotals.reduce((a, b) => (b.count > a.count ? b : a), hourTotals[0]);

  const profitMargin =
    data.collectionMonth > 0
      ? Math.round((data.profitMonth / data.collectionMonth) * 100)
      : 0;
  const expenseRatio =
    data.collectionMonth > 0
      ? Math.min(100, Math.round((data.expensesMonth / data.collectionMonth) * 100))
      : 0;
  const ptBalance = data.ptDue.reduce((s, r) => s + r.balance, 0);
  const pipeline = Math.max(0, data.leadTotal - data.leadJoined);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Analytics"
        title="Reports"
        subtitle={
          <>
            Collection, admission, plan/PT due, retention and peak-hours.
            {data.retention != null && (
              <> Retention this month: <span className="font-semibold text-os-text">{data.retention}%</span></>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {[
              { kind: "gst", label: "GST invoices CSV" },
              { kind: "collection", label: "Collection CSV" },
              { kind: "expenses", label: "Expenses CSV" },
              { kind: "plan-due", label: "Plan Due CSV" },
              { kind: "dues", label: "Dues CSV" },
              { kind: "members", label: "Members CSV" },
            ].map((b) => (
              <a
                key={b.kind}
                href={exportHref(b.kind)}
                className="os-btn os-btn-secondary os-btn-sm"
              >
                {b.label}
              </a>
            ))}
            <a
              href={exportHref("pl-pdf")}
              className="os-btn os-btn-primary os-btn-sm inline-flex items-center gap-1.5"
            >
              <FileText className="h-3.5 w-3.5" /> P&amp;L PDF
            </a>
          </div>
        }
      />

      <ReportsFilters initial={filter} plans={data.plans} branches={data.branches} />

      <ReportsCardsTabs
        periodLabel={data.periodLabel}
        collectionPeriod={data.collectionMonth}
        salesRows={data.salesRows}
        dueCards={data.dueCards}
        exportLinks={[
          { label: "GST invoices CSV", hint: "GST tax breakdown", href: exportHref("gst") },
          { label: "Collection CSV", hint: "All payments in period", href: exportHref("collection") },
          { label: "Expenses CSV", hint: "Expenses by category", href: exportHref("expenses") },
          { label: "Plan Due CSV", hint: "Expiring memberships", href: exportHref("plan-due") },
          { label: "Dues CSV", hint: "Pending member dues", href: exportHref("dues") },
          { label: "Members CSV", hint: "Full member directory", href: exportHref("members") },
          { label: "P&L PDF", hint: "Monthly profit & loss statement", href: exportHref("pl-pdf") },
        ]}
      >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, accent }) => (
          <StatCard key={label} label={label} value={value} icon={Icon} accent={accent} />
        ))}
      </div>

      {/* Trends Range Switcher + Collection / Registrations / Expired + P&L */}
      <div className="space-y-4">
        <div className="inline-flex rounded-xl border border-os-line bg-os-surface p-0.5">
          {(
            [
              { id: "week", label: "Week" },
              { id: "quarter", label: "Quarter" },
              { id: "6m", label: "6 months" },
              { id: "year", label: "Year" },
            ] as const
          ).map((opt) => {
            const active = trendRange === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTrendRange(opt.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors",
                  active
                    ? "bg-os-accent/15 text-os-accent"
                    : "text-os-muted hover:text-os-text"
                )}
              >
                {active && <Check className="h-3.5 w-3.5" />}
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          <div className={cn(CARD, "flex flex-col lg:col-span-8")}>
            <div className={CARD_HEAD}>
              <div>
                <h2 className={CARD_TITLE}>Collection</h2>
                <p className={`mt-0.5 ${MUTED}`}>Payments received</p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "os-badge tabular-nums",
                    momGrowth >= 0 ? "os-badge-success" : "os-badge-danger"
                  )}
                >
                  {momGrowth >= 0 ? "▲" : "▼"} {Math.abs(momGrowth)}% MoM
                </span>
                <div className="inline-flex rounded-lg border border-os-line bg-os-surface-inset p-0.5 text-[11px]">
                  {(["chart", "table"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCollectionView(m)}
                      className={cn(
                        "rounded-md px-2.5 py-1 font-medium capitalize transition-colors",
                        collectionView === m
                          ? "bg-os-surface text-os-text shadow-xs"
                          : "text-os-muted hover:text-os-text"
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-2 pt-4 pb-1">
              {collectionView === "chart" ? (
                <TrendBars data={rangedTrend} dataKey="amount" labelKey="shortLabel" height={230} />
              ) : (
                <div className="max-h-[230px] overflow-auto px-3 pb-2">
                  <table className="w-full text-left text-[12px]">
                    <thead className="border-b border-os-line text-[10px] tracking-wider text-os-muted uppercase">
                      <tr>
                        <th className="py-2">Month</th>
                        <th className="py-2 text-right">Collected</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-os-line/60">
                      {rangedTrend.map((r) => (
                        <tr key={r.label}>
                          <td className="py-2 text-os-text">{r.shortLabel}</td>
                          <td className="py-2 text-right font-semibold text-os-text tabular-nums">
                            {formatINR(r.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="mt-auto grid grid-cols-3 gap-2 border-t border-os-line px-4 py-4 sm:gap-3 sm:px-5">
              {[
                { label: "6-month total", value: formatINR(trendTotal) },
                { label: "Monthly avg", value: formatINR(monthlyAvg) },
                { label: "Best month", value: formatINR(bestMonth.amount) },
              ].map((s) => (
                <div key={s.label} className="min-w-0">
                  <p className="text-[9px] tracking-wide text-os-muted uppercase sm:text-[10px]">{s.label}</p>
                  <p className="mt-0.5 truncate text-[12px] font-semibold text-os-text tabular-nums sm:text-[14px]">{s.value}</p>
                </div>
              ))}
            </div>
          </div>

        <div className={cn(CARD, "flex flex-col lg:col-span-4")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>P&amp;L snapshot</h2>
              <p className={`mt-0.5 ${MUTED}`}>{data.periodLabel}</p>
            </div>
            <span
              className={cn(
                "os-badge tabular-nums",
                data.profitMonth >= 0 ? "os-badge-success" : "os-badge-danger"
              )}
            >
              {profitMargin >= 0 ? "+" : ""}{profitMargin}% margin
            </span>
          </div>
          <div className="space-y-4 p-5">
            {[
              { label: "Collection", value: data.collectionMonth, bar: "bg-os-success", width: 100 },
              { label: "Expenses", value: data.expensesMonth, bar: "bg-os-danger", width: expenseRatio },
              { label: "Profit", value: data.profitMonth, bar: "bg-os-accent", width: Math.max(0, profitMargin) },
            ].map((row) => (
              <div key={row.label}>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-os-secondary">{row.label}</span>
                  <span className="font-semibold text-os-text tabular-nums">{formatINR(row.value)}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-os-inset">
                  <div
                    className={cn("h-full rounded-full transition-[width] duration-700", row.bar)}
                    style={{ width: `${Math.min(100, Math.max(2, row.width))}%` }}
                  />
                </div>
              </div>
            ))}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-os-line bg-os-inset/50 px-3 py-2.5">
                <p className="text-[10px] tracking-wide text-os-muted uppercase">Expense ratio</p>
                <p className="mt-0.5 text-[16px] font-semibold text-os-text tabular-nums">{expenseRatio}%</p>
              </div>
              <div className="rounded-xl border border-os-line bg-os-inset/50 px-3 py-2.5">
                <p className="text-[10px] tracking-wide text-os-muted uppercase">Dues pending</p>
                <p className="mt-0.5 text-[16px] font-semibold text-os-warning tabular-nums">
                  {formatINR(data.duesPending)}
                </p>
              </div>
            </div>
          </div>
        </div>
        </div>

        {/* New registrations + Expired memberships */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={CARD}>
            <div className={CARD_HEAD}>
              <div>
                <h2 className={CARD_TITLE}>New registrations</h2>
                <p className={`mt-0.5 ${MUTED}`}>Members added</p>
              </div>
              <div className="inline-flex rounded-lg border border-os-line bg-os-surface-inset p-0.5 text-[11px]">
                {(["chart", "table"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRegView(m)}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-medium capitalize transition-colors",
                      regView === m
                        ? "bg-os-surface text-os-text shadow-xs"
                        : "text-os-muted hover:text-os-text"
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div className="px-2 pt-4 pb-3">
              {regView === "chart" ? (
                <TrendBars
                  data={rangedTrend}
                  dataKey="registrations"
                  labelKey="shortLabel"
                  height={200}
                />
              ) : (
                <div className="max-h-[200px] overflow-auto px-3 pb-2">
                  <table className="w-full text-left text-[12px]">
                    <thead className="border-b border-os-line text-[10px] tracking-wider text-os-muted uppercase">
                      <tr>
                        <th className="py-2">Month</th>
                        <th className="py-2 text-right">Members added</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-os-line/60">
                      {rangedTrend.map((r) => (
                        <tr key={r.label}>
                          <td className="py-2 text-os-text">{r.shortLabel}</td>
                          <td className="py-2 text-right font-semibold text-os-text tabular-nums">
                            {r.registrations}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className={CARD}>
            <div className={CARD_HEAD}>
              <div>
                <h2 className={CARD_TITLE}>Expired memberships</h2>
                <p className={`mt-0.5 ${MUTED}`}>Plans that ended</p>
              </div>
              <div className="inline-flex rounded-lg border border-os-line bg-os-surface-inset p-0.5 text-[11px]">
                {(["chart", "table"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setExpView(m)}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-medium capitalize transition-colors",
                      expView === m
                        ? "bg-os-surface text-os-text shadow-xs"
                        : "text-os-muted hover:text-os-text"
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div className="px-2 pt-4 pb-3">
              {expView === "chart" ? (
                <TrendBars
                  data={rangedTrend}
                  dataKey="expired"
                  labelKey="shortLabel"
                  height={200}
                />
              ) : (
                <div className="max-h-[200px] overflow-auto px-3 pb-2">
                  <table className="w-full text-left text-[12px]">
                    <thead className="border-b border-os-line text-[10px] tracking-wider text-os-muted uppercase">
                      <tr>
                        <th className="py-2">Month</th>
                        <th className="py-2 text-right">Plans ended</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-os-line/60">
                      {rangedTrend.map((r) => (
                        <tr key={r.label}>
                          <td className="py-2 text-os-text">{r.shortLabel}</td>
                          <td className="py-2 text-right font-semibold text-os-text tabular-nums">
                            {r.expired}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mode / source / funnel */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className={cn(CARD, "flex flex-col")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>By payment mode</h2>
              <p className={`mt-0.5 ${MUTED}`}>This month split</p>
            </div>
            <span className="os-badge os-badge-muted tabular-nums">
              {data.byMode.length} modes
            </span>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-5">
            <div className="relative">
              <div
                className="h-40 w-40 rounded-full"
                style={{ background: donut }}
                role="img"
                aria-label="Collection split by payment mode"
              />
              <div className="absolute inset-[18px] flex flex-col items-center justify-center rounded-full border border-os-line bg-os-surface">
                <span className="text-[9px] tracking-[0.14em] text-os-muted uppercase">Total</span>
                <span className="mt-0.5 text-[15px] font-semibold text-os-text tabular-nums">
                  {formatINR(modeTotal)}
                </span>
              </div>
            </div>
            <div className="w-full space-y-2">
              {data.byMode.length === 0 ? (
                <p className="text-center text-[12px] text-os-muted">No payments this month.</p>
              ) : (
                data.byMode.map((m, i) => {
                  const pct = modeTotal > 0 ? Math.round((m.amount / modeTotal) * 100) : 0;
                  return (
                    <div key={m.label} className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className={cn("h-2 w-2 shrink-0 rounded-full", PIE_SLICES[i % PIE_SLICES.length])} />
                        <span className="truncate text-os-secondary capitalize">{m.label}</span>
                        <span className="text-[10px] text-os-muted tabular-nums">{pct}%</span>
                      </span>
                      <span className="font-semibold text-os-text tabular-nums">{formatINR(m.amount)}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className={cn(CARD, "flex flex-col")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Admission source</h2>
              <p className={`mt-0.5 ${MUTED}`}>Where members come from</p>
            </div>
            <span className="os-badge os-badge-muted tabular-nums">{sourceTotal} joins</span>
          </div>
          <div className="flex flex-1 flex-col justify-center gap-3.5 p-5">
            {data.sourceBreakdown.length === 0 ? (
              <p className="text-center text-[12px] text-os-muted">No data</p>
            ) : (
              data.sourceBreakdown.map((s, i) => {
                const pct = Math.round((s.joins / sourceTotal) * 100);
                return (
                  <div key={s.source}>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="capitalize text-os-secondary">{s.source}</span>
                      <span className="text-os-muted tabular-nums">
                        {s.joins} · {pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-os-inset">
                      <div
                        className="h-full rounded-full transition-[width] duration-700"
                        style={{
                          width: `${Math.max(2, Math.round((s.joins / maxSource) * 100))}%`,
                          backgroundColor: MODE_COLORS[i % MODE_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <div className="border-t border-os-line px-5 py-3 text-[11px] text-os-muted">
            Leads:{" "}
            <span className="font-semibold text-os-text tabular-nums">{data.leadJoined}</span> joined /{" "}
            <span className="font-semibold text-os-text tabular-nums">{data.leadTotal}</span> total
          </div>
        </div>

        <div className={cn(CARD, "flex flex-col")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Lead funnel</h2>
              <p className={`mt-0.5 ${MUTED}`}>Enquiry to admission</p>
            </div>
            <span className="os-badge os-badge-accent tabular-nums">{data.leadConversion}%</span>
          </div>
          <div className="flex flex-1 flex-col justify-center gap-4 p-5">
            {[
              { label: "Total leads", value: data.leadTotal, tone: "bg-os-accent", pct: 100 },
              { label: "Joined", value: data.leadJoined, tone: "bg-os-success", pct: data.leadConversion },
              { label: "In pipeline", value: pipeline, tone: "bg-os-warning", pct: Math.round((pipeline / Math.max(1, data.leadTotal)) * 100) },
            ].map((row, i) => (
              <div key={row.label}>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-2 text-os-secondary">
                    <span className="grid h-5 w-5 place-items-center rounded-md bg-os-raised text-[10px] font-semibold text-os-muted tabular-nums">
                      {i + 1}
                    </span>
                    {row.label}
                  </span>
                  <span className="font-semibold text-os-text tabular-nums">{row.value}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-os-inset">
                  <div
                    className={cn("h-full rounded-full transition-[width] duration-700", row.tone)}
                    style={{ width: `${Math.min(100, Math.max(2, row.pct))}%` }}
                  />
                </div>
              </div>
            ))}
            <div className="mt-1 flex items-center justify-between rounded-xl border border-os-line bg-os-inset/50 px-3.5 py-2.5">
              <span className="text-[11px] text-os-muted">Lead → member conversion</span>
              <span className="text-[15px] font-semibold text-os-success tabular-nums">
                {data.leadConversion}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Footfall + busiest slots + retention */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className={cn(CARD, "flex flex-col lg:col-span-7")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Weekday footfall</h2>
              <p className={`mt-0.5 ${MUTED}`}>Check-ins · last 28 days</p>
            </div>
            <span className="os-badge os-badge-muted tabular-nums">
              {weekday.reduce((s, d) => s + d.count, 0)} visits
            </span>
          </div>
          <div className="p-4">
            <TrendBars data={weekday} dataKey="count" height={200} color="var(--os-accent)" />
          </div>
        </div>

        <div className={cn(CARD, "flex flex-col lg:col-span-5")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Busiest slots</h2>
              <p className={`mt-0.5 ${MUTED}`}>Peak rush windows</p>
            </div>
          </div>
          <div className="flex-1 space-y-2.5 p-5">
            {busiest.length === 0 ? (
              <p className="text-[12px] text-os-muted">No check-in data yet.</p>
            ) : (
              busiest.map((slot, i) => (
                <div key={`${slot.day}-${slot.hour}`} className="flex items-center gap-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-os-raised text-[10px] font-semibold text-os-muted tabular-nums">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-medium text-os-text">
                        {slot.day} · {hourLabel(slot.hour)}
                      </span>
                      <span className="text-os-muted tabular-nums">{slot.count}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-os-inset">
                      <div
                        className="h-full rounded-full bg-os-accent transition-[width] duration-700"
                        style={{ width: `${Math.max(4, Math.round((slot.count / heatMax) * 100))}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Plan due + PT due */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cn(CARD, "flex flex-col overflow-hidden")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Plan due · {dueWindowLabel}</h2>
              <p className={`mt-0.5 ${MUTED}`}>{data.planDue.length} renewals lined up</p>
            </div>
          </div>
          {data.planDue.length === 0 ? (
            <p className="px-5 py-10 text-center text-[12px] text-os-muted">Nothing is expiring.</p>
          ) : (
            <ul className="flex-1 divide-y divide-os-line">
              {data.planDue.map((r, i) => (
                <li key={`${r.name}-${i}`} className="flex items-center justify-between gap-3 px-5 py-3.5 text-[13px] transition-colors hover:bg-os-raised/50">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-os-text">{r.name}</p>
                    <p className="truncate text-[11px] text-os-muted">{r.plan ?? "—"}</p>
                  </div>
                  <span className="shrink-0 rounded-md border border-os-line bg-os-inset/60 px-2 py-0.5 text-[10px] font-medium text-os-warning tabular-nums">
                    {formatDateIST(r.till)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto flex items-center justify-between border-t border-os-line px-5 py-3 text-[11px] text-os-muted">
            <span className="capitalize">{dueWindowLabel}</span>
            <span className="font-semibold text-os-text tabular-nums">
              {data.planDue.length} renewals
            </span>
          </div>
        </div>

        <div className={cn(CARD, "flex flex-col overflow-hidden")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>PT packs · balance</h2>
              <p className={`mt-0.5 ${MUTED}`}>{ptBalance} sessions left across packs</p>
            </div>
          </div>
          {data.ptDue.length === 0 ? (
            <p className="px-5 py-10 text-center text-[12px] text-os-muted">No PT packs.</p>
          ) : (
            <ul className="flex-1 divide-y divide-os-line">
              {data.ptDue.map((r, i) => (
                <li key={`${r.name}-${i}`} className="flex items-center justify-between gap-3 px-5 py-3.5 text-[13px] transition-colors hover:bg-os-raised/50">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-os-text">{r.name}</p>
                    <p className="truncate text-[11px] text-os-muted">
                      {r.expiry ? `Expires ${formatDateIST(r.expiry)}` : "No expiry"}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "os-badge shrink-0 tabular-nums",
                      r.balance <= 2 ? "os-badge-danger" : "os-badge-muted"
                    )}
                  >
                    {r.balance} sessions
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto flex items-center justify-between border-t border-os-line px-5 py-3 text-[11px] text-os-muted">
            <span>Active packs</span>
            <span className="font-semibold text-os-text tabular-nums">
              {data.ptDue.length} packs · {ptBalance} sessions
            </span>
          </div>
        </div>
      </div>

      {/* Expense Category + Plan-wise Revenue */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cn(CARD, "flex flex-col overflow-hidden")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Expense categories</h2>
              <p className={`mt-0.5 ${MUTED}`}>{data.periodLabel}</p>
            </div>
            <span className="text-[12px] font-semibold text-os-danger tabular-nums">
              {formatINR(data.expensesMonth)}
            </span>
          </div>
          {data.expenseByCategory.length === 0 ? (
            <p className="px-5 py-10 text-center text-[12px] text-os-muted">
              No expenses recorded in this period.
            </p>
          ) : (
            <div className="space-y-3.5 p-5">
              {data.expenseByCategory.map((e, i) => {
                const pct = Math.round((e.amount / expTotal) * 100);
                return (
                  <div key={e.category}>
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="font-medium capitalize text-os-text">
                        {e.category}{" "}
                        <span className="text-[11px] text-os-muted">({e.count})</span>
                      </span>
                      <span className="font-semibold text-os-text tabular-nums">
                        {formatINR(e.amount)}{" "}
                        <span className="text-[11px] font-normal text-os-muted">· {pct}%</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-os-inset">
                      <div
                        className={cn("h-full rounded-full", PIE_SLICES[i % PIE_SLICES.length])}
                        style={{ width: `${Math.max(3, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className={cn(CARD, "flex flex-col overflow-hidden")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Plan-wise revenue &amp; joins</h2>
              <p className={`mt-0.5 ${MUTED}`}>{data.periodLabel}</p>
            </div>
            <span className="text-[11px] text-os-muted">
              {data.planBreakdown.length} plans
            </span>
          </div>
          {data.planBreakdown.length === 0 ? (
            <p className="px-5 py-10 text-center text-[12px] text-os-muted">
              No plan data for this period.
            </p>
          ) : (
            <div className="space-y-3.5 p-5">
              {data.planBreakdown.map((p) => {
                const pct = Math.round((p.revenue / maxPlanRev) * 100);
                return (
                  <div key={p.id}>
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-os-text">
                        {p.name}{" "}
                        <span className="text-[11px] text-os-muted">
                          ({p.members} {p.members === 1 ? "member" : "members"})
                        </span>
                      </span>
                      <span className="font-semibold text-os-accent tabular-nums">
                        {formatINR(p.revenue)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-os-inset">
                      <div
                        className="h-full rounded-full bg-os-accent"
                        style={{ width: `${Math.max(3, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Pending Dues Aging + Member Status & Churn Risk */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cn(CARD, "flex flex-col overflow-hidden")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Pending dues · aging</h2>
              <p className={`mt-0.5 ${MUTED}`}>
                {data.duesList.length} invoices awaiting collection
              </p>
            </div>
            <Link
              href="/owner/billing"
              className="text-[11px] font-semibold text-os-accent hover:underline"
            >
              Collect in Billing →
            </Link>
          </div>
          {data.duesList.length === 0 ? (
            <p className="px-5 py-10 text-center text-[12px] text-os-muted">
              Zero pending dues. All invoices are settled.
            </p>
          ) : (
            <ul className="divide-y divide-os-line">
              {data.duesList.map((d) => {
                const wa = waHref(
                  d.phone,
                  `Hi ${d.memberName}, friendly reminder from THE FREAK GYM: payment of ${formatINR(d.amount)} for invoice ${d.invoiceNo} is due (${d.dueDate}).`
                );
                return (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[12.5px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-os-text">{d.memberName}</p>
                      <p className="font-mono text-[11px] text-os-muted">
                        {d.invoiceNo} · Due {formatDateIST(d.dueDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "os-badge tabular-nums",
                          d.daysOverdue >= 30
                            ? "os-badge-danger"
                            : d.daysOverdue > 7
                              ? "os-badge-warning"
                              : "os-badge-muted"
                        )}
                      >
                        {d.daysOverdue > 0 ? `${d.daysOverdue}d overdue` : "Due"}
                      </span>
                      <span className="font-semibold text-os-warning tabular-nums">
                        {formatINR(d.amount)}
                      </span>
                      {wa && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noreferrer"
                          title="Send WhatsApp reminder"
                          className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-1.5 text-emerald-400 transition hover:bg-emerald-500/20"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <div className={cn(CARD, "overflow-hidden")}>
            <div className={CARD_HEAD}>
              <div>
                <h2 className={CARD_TITLE}>Member status breakdown</h2>
                <p className={`mt-0.5 ${MUTED}`}>Across all registered members</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 p-5 sm:grid-cols-3">
              {data.memberStatusBreakdown.map((s) => (
                <div
                  key={s.status}
                  className="rounded-xl border border-os-line bg-os-inset/50 px-3 py-2.5"
                >
                  <p className="text-[10px] tracking-wide text-os-muted uppercase">
                    {s.status.replace(/_/g, " ")}
                  </p>
                  <p className="mt-0.5 text-[16px] font-semibold text-os-text tabular-nums">
                    {s.count}{" "}
                    <span className="text-[11px] font-normal text-os-muted">
                      ({Math.round((s.count / totalStatusCount) * 100)}%)
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className={cn(CARD, "flex-1 overflow-hidden")}>
            <div className={CARD_HEAD}>
              <div>
                <h2 className={CARD_TITLE}>Churn alert · inactive 7+ days</h2>
                <p className={`mt-0.5 ${MUTED}`}>
                  Active members who haven&apos;t checked in recently
                </p>
              </div>
              <UserX className="h-4 w-4 text-os-warning" />
            </div>
            {data.inactiveMembers.length === 0 ? (
              <p className="px-5 py-8 text-center text-[12px] text-os-muted">
                All active members checked in within the last 7 days.
              </p>
            ) : (
              <ul className="divide-y divide-os-line">
                {data.inactiveMembers.slice(0, 6).map((m) => {
                  const wa = waHref(
                    m.phone,
                    `Hi ${m.name}, we missed you at THE FREAK GYM! Let us know if you need help adjusting your workout or diet schedule.`
                  );
                  return (
                    <li
                      key={m.id}
                      className="flex items-center justify-between gap-3 px-5 py-2.5 text-[12.5px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-os-text">
                          {m.name}{" "}
                          <span className="font-mono text-[11px] text-os-muted">
                            ({m.memberCode})
                          </span>
                        </p>
                        <p className="text-[11px] text-os-muted">
                          {m.lastCheckIn
                            ? `Last visit ${formatDateIST(m.lastCheckIn)}`
                            : "No check-ins yet"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="os-badge os-badge-warning tabular-nums">
                          {m.daysInactive}d absent
                        </span>
                        {wa && (
                          <a
                            href={wa}
                            target="_blank"
                            rel="noreferrer"
                            title="Check in via WhatsApp"
                            className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-1.5 text-emerald-400 transition hover:bg-emerald-500/20"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Heatmap */}
      <div className={cn(CARD, "overflow-hidden")}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-os-line px-5 py-4">
          <div>
            <h2 className={CARD_TITLE}>Peak hours · last 28 days</h2>
            <p className={`mt-0.5 ${MUTED}`}>Darker colour = more crowd. This drives the best-time suggestion.</p>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-os-muted">
            <span>Low</span>
            {[15, 40, 65, 90].map((pct) => (
              <span
                key={pct}
                className="h-3 w-4 rounded-[3px]"
                style={{
                  backgroundColor: `color-mix(in srgb, var(--os-accent) ${pct}%, transparent)`,
                }}
              />
            ))}
            <span>High</span>
          </div>
        </div>
        <div className="grid gap-5 p-5 lg:grid-cols-[auto_minmax(0,1fr)]">
          <div className="overflow-x-auto">
            <table className="border-separate border-spacing-1 text-[10px]">
              <thead>
                <tr>
                  <th className="pr-2 text-left font-medium text-os-muted">Day</th>
                  {HOURS.map((h) => (
                    <th key={h} className="w-6 text-center font-medium text-os-muted">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map((day) => (
                  <tr key={day}>
                    <td className="pr-2 font-semibold text-os-secondary">{day}</td>
                    {HOURS.map((hour) => {
                      const pct = heatCell(day, hour);
                      const count = data.heatmap.find((h) => h.day === day && h.hour === hour)?.count ?? 0;
                      return (
                        <td key={hour} className="p-0">
                          <div
                            title={`${day} ${hourLabel(hour)} · ${count} check-ins`}
                            className="h-5 w-6 rounded-[4px] transition-transform hover:scale-125"
                            style={{
                              backgroundColor:
                                pct === 0
                                  ? "var(--os-surface-inset)"
                                  : `color-mix(in srgb, var(--os-accent) ${15 + Math.round(pct * 85)}%, transparent)`,
                            }}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                { label: "Busiest day", value: busiestDay.label, hint: `${busiestDay.count} check-ins`, tone: "text-os-accent" },
                { label: "Busiest hour", value: hourLabel(busiestHour.hour), hint: `${busiestHour.count} check-ins`, tone: "text-os-success" },
                { label: "Quietest day", value: quietestDay.label, hint: `${quietestDay.count} check-ins`, tone: "text-os-warning" },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-xl border border-os-line bg-os-inset/50 px-3.5 py-3"
                >
                  <p className="text-[10px] tracking-wide text-os-muted uppercase">{s.label}</p>
                  <p className={`mt-0.5 text-[15px] font-semibold tabular-nums ${s.tone}`}>{s.value}</p>
                  <p className="text-[10px] text-os-muted tabular-nums">{s.hint}</p>
                </div>
              ))}
            </div>
            {busiest[0] && (
              <p className="rounded-xl border border-os-line bg-os-inset/50 px-3.5 py-2.5 text-[11px] text-os-secondary lg:mt-auto">
                <span className="font-semibold text-os-text">Best-time suggestion:</span>{" "}
                {busiest[0].day} · {hourLabel(busiest[0].hour)} is the busiest — schedule promotions/classes in this slot.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Retention */}
      {data.retention != null && (
        <div className={cn(CARD, "flex flex-col gap-6 p-5 sm:flex-row sm:items-center")}>
          <div className="relative shrink-0">
            <div
              className="h-28 w-28 rounded-full"
              style={{
                background: `conic-gradient(var(--os-success) ${Math.min(100, Math.max(0, data.retention))}%, var(--os-surface-inset) 0)`,
              }}
            />
            <div className="absolute inset-[12px] flex flex-col items-center justify-center rounded-full border border-os-line bg-os-surface">
              <span className="text-[22px] font-semibold text-os-text tabular-nums">{data.retention}%</span>
              <span className="text-[9px] tracking-[0.14em] text-os-muted uppercase">retention</span>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className={CARD_TITLE}>Retention · this month</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-os-muted">
              {data.retention}% of expired subscriptions renewed. To improve retention, send a renewal nudge 7 days before expiry.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="os-badge os-badge-success">
                {data.activeMembers} active members
              </span>
              <span className="os-badge os-badge-muted">
                {data.newJoinsMonth} new joins
              </span>
              <span className="os-badge os-badge-warning">
                {data.planDue.length} renewals in 14 days
              </span>
            </div>
          </div>
          <div className="hidden w-px self-stretch bg-os-line sm:block" />
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-1 sm:gap-3">
            {[
              { label: "Lead conversion", value: `${data.leadConversion}%` },
              { label: "Expense ratio", value: `${expenseRatio}%` },
              { label: "Profit margin", value: `${profitMargin}%` },
            ].map((s) => (
              <div key={s.label}>
                <p className="text-[10px] tracking-wide text-os-muted uppercase">{s.label}</p>
                <p className="text-[15px] font-semibold text-os-text tabular-nums">{s.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {demo && (
        <p className="text-[10px] text-os-muted">
          Demo data · connect DATABASE_URL to see real reports.
        </p>
      )}
      </ReportsCardsTabs>
    </div>
  );
}
