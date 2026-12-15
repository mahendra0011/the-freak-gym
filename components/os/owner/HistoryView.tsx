"use client";

import { useState } from "react";
import { CalendarClock, Download, FileText, IndianRupee, Layers, Receipt, ScrollText, Search } from "lucide-react";

type Tab = "checkins" | "payments" | "plans" | "audit";

export type HistoryData = {
  checkins: { member: string; id: string; time: string; method: string }[];
  payments: { id: string; invoiceId: string | null; receipt: string; member: string; amount: string; mode: string; date: string }[];
  plans: { member: string; action: string; date: string }[];
  audit: { actor: string; action: string; time: string }[];
};

export default function HistoryView({ data }: { data: HistoryData }) {
  const [tab, setTab] = useState<Tab>("checkins");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();

  const tabs: { id: Tab; label: string; icon: typeof CalendarClock }[] = [
    { id: "checkins", label: "Check-in History", icon: CalendarClock },
    { id: "payments", label: "Payment History", icon: IndianRupee },
    { id: "plans", label: "Plan & Freeze Log", icon: Layers },
    { id: "audit", label: "Admin Audit", icon: ScrollText },
  ];

  const exportCsv = () => {
    // Export respects the active search filter (same predicates as the tables).
    const rows =
      tab === "checkins"
        ? [
            ["Member", "Code", "Time", "Method"],
            ...data.checkins
              .filter((c) => !q || c.member.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
              .map((c) => [c.member, c.id, c.time, c.method]),
          ]
        : tab === "payments"
          ? [
              ["Receipt", "Member", "Amount", "Mode", "Date"],
              ...data.payments
                .filter((p) => !q || p.member.toLowerCase().includes(q) || p.receipt.toLowerCase().includes(q))
                .map((p) => [p.receipt, p.member, p.amount, p.mode, p.date]),
            ]
          : tab === "plans"
            ? [
                ["Member", "Action", "Date"],
                ...data.plans
                  .filter((pl) => !q || pl.member.toLowerCase().includes(q) || pl.action.toLowerCase().includes(q))
                  .map((pl) => [pl.member, pl.action, pl.date]),
              ]
            : [
                ["Actor", "Action", "Time"],
                ...data.audit
                  .filter((a) => !q || a.action.toLowerCase().includes(q) || a.actor.toLowerCase().includes(q))
                  .map((a) => [a.actor, a.action, a.time]),
              ];

    const csv = rows
      .map((r, ri) =>
        r
          .map((v) => {
            const raw = String(v);
            const safe = ri === 0 || !/^\s*[=+\-@|%]/.test(raw) ? raw : `'${raw}`;
            return `"${safe.replace(/"/g, '""')}"`;
          })
          .join(",")
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `freak-gym-${tab}-history.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "border-os-accent bg-os-accent-soft text-os-accent"
                    : "border-os-line bg-os-surface text-os-muted hover:text-os-text"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex h-9 items-center gap-2 rounded-xl border border-os-line bg-os-surface px-3">
            <Search className="h-3.5 w-3.5 text-os-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              className="w-36 bg-transparent text-xs text-os-text outline-none"
            />
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-os-line bg-os-surface px-3 text-xs font-semibold text-os-text hover:border-os-accent/40"
          >
            <Download className="h-3.5 w-3.5 text-os-accent" />
            CSV
          </button>
        </div>
      </div>

      <div className="divide-y divide-os-line rounded-2xl border border-os-line bg-os-surface">
        {tab === "checkins" &&
          data.checkins
            .filter((c) => !q || c.member.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
            .map((c, i) => (
              <div key={i} className="flex items-center justify-between px-5 py-3.5 text-xs">
                <div>
                  <div className="font-semibold text-os-text">
                    {c.member} <span className="font-mono text-os-muted">({c.id})</span>
                  </div>
                  <div className="text-os-muted">{c.time}</div>
                </div>
                <span className="rounded-full bg-os-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-os-success">
                  {c.method}
                </span>
              </div>
            ))}

        {tab === "payments" &&
          data.payments
            .filter((p) => !q || p.member.toLowerCase().includes(q) || p.receipt.toLowerCase().includes(q))
            .map((p) => (
              <div
                key={p.id || p.receipt}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
              >
                <div>
                  <div className="font-semibold text-os-text">
                    {p.member} · {p.amount}
                  </div>
                  <div className="font-mono text-[11px] text-os-muted">
                    {p.receipt} · {p.date}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-os-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-os-accent">
                    {p.mode}
                  </span>
                  {p.id && !p.id.startsWith("demo-") && (
                    <a
                      href={`/api/v1/payments/${p.id}/receipt`}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 transition hover:bg-emerald-500/20"
                    >
                      <Receipt className="h-3 w-3" /> Receipt
                    </a>
                  )}
                  {p.invoiceId && (
                    <a
                      href={`/api/v1/invoices/${p.invoiceId}/pdf`}
                      className="inline-flex items-center gap-1 rounded-lg border border-os-line bg-os-raised px-2.5 py-1 text-[11px] font-semibold text-os-accent transition hover:border-os-accent/40"
                    >
                      <FileText className="h-3 w-3" /> Invoice
                    </a>
                  )}
                </div>
              </div>
            ))}

        {tab === "plans" &&
          data.plans
            .filter((pl) => !q || pl.member.toLowerCase().includes(q) || pl.action.toLowerCase().includes(q))
            .map((pl, i) => (
              <div key={i} className="flex items-center justify-between px-5 py-3.5 text-xs">
                <div className="font-semibold text-os-text">
                  {pl.member} — {pl.action}
                </div>
                <span className="text-os-muted">{pl.date}</span>
              </div>
            ))}

        {tab === "audit" &&
          data.audit
            .filter((a) => !q || a.action.toLowerCase().includes(q) || a.actor.toLowerCase().includes(q))
            .map((a, i) => (
              <div key={i} className="flex items-center justify-between px-5 py-3.5 text-xs">
                <div className="font-semibold text-os-text">{a.action}</div>
                <span className="text-os-muted">
                  {a.actor} · {a.time}
                </span>
              </div>
            ))}
      </div>
    </div>
  );
}
