"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Filter, RotateCcw } from "lucide-react";
import type { DueWindow, ReportPeriod, ReportsFilter } from "@/lib/os/reports";

const FIELD =
  "h-9 rounded-lg border border-os-line bg-os-inset px-2.5 text-[12px] text-os-text outline-none transition focus:border-os-accent";

export default function ReportsFilters({
  initial,
  plans,
  branches,
}: {
  initial: ReportsFilter;
  plans: { id: string; name: string }[];
  branches: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [period, setPeriod] = useState<ReportPeriod>(initial.period ?? "month");
  const [from, setFrom] = useState(initial.from ?? "");
  const [to, setTo] = useState(initial.to ?? "");
  const [mode, setMode] = useState(initial.mode ?? "all");
  const [dueWindow, setDueWindow] = useState<DueWindow>(initial.dueWindow ?? "14d");
  const [planId, setPlanId] = useState(initial.planId ?? "all");
  const [branchId, setBranchId] = useState(initial.branchId ?? "all");

  const apply = (next?: Partial<{
    period: ReportPeriod;
    from: string;
    to: string;
    mode: string;
    dueWindow: DueWindow;
    planId: string;
    branchId: string;
  }>) => {
    const p = next?.period ?? period;
    const f = next?.from ?? from;
    const t = next?.to ?? to;
    const m = next?.mode ?? mode;
    const dw = next?.dueWindow ?? dueWindow;
    const pl = next?.planId ?? planId;
    const br = next?.branchId ?? branchId;

    const params = new URLSearchParams();
    if (p && p !== "month") params.set("period", p);
    if (p === "custom" && f) params.set("from", f);
    if (p === "custom" && t) params.set("to", t);
    if (m && m !== "all") params.set("mode", m);
    if (dw && dw !== "14d") params.set("dueWindow", dw);
    if (pl && pl !== "all") params.set("planId", pl);
    if (br && br !== "all") params.set("branchId", br);

    const qs = params.toString();
    router.push(qs ? `/owner/reports?${qs}` : "/owner/reports");
  };

  const reset = () => {
    setPeriod("month");
    setFrom("");
    setTo("");
    setMode("all");
    setDueWindow("14d");
    setPlanId("all");
    setBranchId("all");
    router.push("/owner/reports");
  };

  const hasFilters =
    period !== "month" ||
    mode !== "all" ||
    dueWindow !== "14d" ||
    planId !== "all" ||
    branchId !== "all";

  return (
    <div className="rounded-2xl border border-os-line bg-os-surface p-3.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="inline-flex items-center gap-1.5 pr-1 text-[11px] font-semibold tracking-wider text-os-muted uppercase">
          <Filter className="h-3.5 w-3.5 text-os-accent" />
          Filters
        </div>

        <select
          aria-label="Date range"
          value={period}
          onChange={(e) => {
            const val = e.target.value as ReportPeriod;
            setPeriod(val);
            if (val !== "custom") apply({ period: val });
          }}
          className={FIELD}
        >
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="7d">Last 7 days</option>
          <option value="month">This month</option>
          <option value="last_month">Last month</option>
          <option value="3m">Last 3 months</option>
          <option value="6m">Last 6 months</option>
          <option value="year">This year</option>
          <option value="all">All time</option>
          <option value="custom">Custom range</option>
        </select>

        {period === "custom" && (
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="date"
              aria-label="From date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={FIELD}
            />
            <span className="text-[11px] text-os-muted">to</span>
            <input
              type="date"
              aria-label="To date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={FIELD}
            />
            <button
              type="button"
              onClick={() => apply({ period: "custom", from, to })}
              className="os-btn os-btn-primary os-btn-sm"
            >
              Apply
            </button>
          </div>
        )}

        <select
          aria-label="Payment mode"
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            apply({ mode: e.target.value });
          }}
          className={FIELD}
        >
          <option value="all">All payment modes</option>
          <option value="upi">UPI</option>
          <option value="cash">Cash</option>
          <option value="card">Card</option>
          <option value="online">Online</option>
          <option value="bank_transfer">Bank Transfer</option>
          <option value="cheque">Cheque</option>
          <option value="netbanking">Netbanking</option>
          <option value="cheque">Cheque</option>
          <option value="online">Online</option>
        </select>

        <select
          aria-label="Plan due window"
          value={dueWindow}
          onChange={(e) => {
            const val = e.target.value as DueWindow;
            setDueWindow(val);
            apply({ dueWindow: val });
          }}
          className={FIELD}
        >
          <option value="7d">Expiring: Next 7 days</option>
          <option value="14d">Expiring: Next 14 days</option>
          <option value="30d">Expiring: Next 30 days</option>
          <option value="expired">Already expired</option>
        </select>

        {plans.length > 0 && (
          <select
            aria-label="Membership plan"
            value={planId}
            onChange={(e) => {
              setPlanId(e.target.value);
              apply({ planId: e.target.value });
            }}
            className={FIELD}
          >
            <option value="all">All plans</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}

        {branches.length > 1 && (
          <select
            aria-label="Branch"
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              apply({ branchId: e.target.value });
            }}
            className={FIELD}
          >
            <option value="all">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}

        {hasFilters && (
          <button
            type="button"
            onClick={reset}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-os-line bg-os-raised px-3 text-[12px] font-medium text-os-secondary transition hover:text-os-text"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
