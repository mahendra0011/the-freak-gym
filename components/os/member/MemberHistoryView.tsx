"use client";

import { useState } from "react";
import { CalendarClock, Download, Dumbbell, FileText, IndianRupee, Layers, Receipt } from "lucide-react";
import { formatDateIST, formatINR } from "@/lib/os/format";

export type MemberHistoryData = {
  checkins: { date: string; time: string }[];
  payments: { id: string; invoiceId: string | null; receipt: string; amount: string; mode: string; status: string; paidAt: string }[];
  workouts: { date: string; title: string; volumeKg: number; pr: string | null }[];
  plans: { id: string; planName: string; start: string; end: string; status: string }[];
};

type Tab = "checkins" | "payments" | "workouts" | "plans";

export default function MemberHistoryView({
  data,
  demo,
}: {
  data: MemberHistoryData;
  demo: boolean;
}) {
  const [tab, setTab] = useState<Tab>("checkins");

  const tabs: { id: Tab; label: string; icon: typeof CalendarClock }[] = [
    { id: "checkins", label: "Check-ins", icon: CalendarClock },
    { id: "payments", label: "Payments", icon: IndianRupee },
    { id: "workouts", label: "Workouts & PRs", icon: Dumbbell },
    { id: "plans", label: "Plans & Freezes", icon: Layers },
  ];

  const empty: Record<Tab, string> = {
    checkins: "No check-ins recorded yet.",
    payments: "No payments recorded yet.",
    workouts: "No workouts logged yet.",
    plans: "No plan history yet.",
  };

  const list =
    tab === "checkins"
      ? data.checkins
      : tab === "payments"
        ? data.payments
        : tab === "workouts"
          ? data.workouts
          : data.plans;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-os-text">Activity History</h1>
        <p className="mt-1 text-xs text-os-muted">
          Your complete check-ins, payment receipts, workout PRs, and plan timeline.
        </p>
      </div>

      {demo && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-2.5 text-[11px] text-amber-400">
          Demo data — live history appears once your account is linked to the gym.
        </div>
      )}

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

      <div className="divide-y divide-os-line rounded-2xl border border-os-line bg-os-surface">
        {list.length === 0 && (
          <div className="px-5 py-10 text-center text-xs text-os-muted">{empty[tab]}</div>
        )}

        {tab === "checkins" &&
          data.checkins.map((c, i) => (
            <div key={i} className="flex items-center justify-between px-5 py-3.5 text-xs">
              <div>
                <div className="font-semibold text-os-text">{formatDateIST(c.date)}</div>
                <div className="text-os-muted">{c.time}</div>
              </div>
              <span className="rounded-full bg-os-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-os-success">
                Checked in
              </span>
            </div>
          ))}

        {tab === "payments" &&
          data.payments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
              <div>
                <div className="font-semibold text-os-text">{formatINR(Number(p.amount))}</div>
                <div className="font-mono text-[11px] text-os-muted">
                  {p.receipt} · {formatDateIST(p.paidAt.slice(0, 10))} · {p.mode.toUpperCase()}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!p.id.startsWith("demo-") && (
                  <a
                    href={`/api/v1/payments/${p.id}/receipt`}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-400 transition hover:bg-emerald-500/20"
                  >
                    <Receipt className="h-3 w-3" /> Receipt
                  </a>
                )}
                {p.invoiceId && (
                  <a
                    href={`/api/v1/invoices/${p.invoiceId}/pdf`}
                    className="inline-flex items-center gap-1 rounded-md border border-os-line px-2.5 py-1 text-[10px] font-semibold text-os-accent transition hover:bg-os-raised"
                  >
                    <FileText className="h-3 w-3" /> Invoice
                  </a>
                )}
                <span className="rounded-full bg-os-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-os-success">
                  {p.status}
                </span>
              </div>
            </div>
          ))}

        {tab === "workouts" &&
          data.workouts.map((w, i) => (
            <div key={i} className="flex items-center justify-between px-5 py-3.5 text-xs">
              <div>
                <div className="font-semibold text-os-text">{w.title}</div>
                <div className="text-os-muted">
                  {formatDateIST(w.date)} · Volume {w.volumeKg.toLocaleString("en-IN")} kg
                </div>
              </div>
              {w.pr && (
                <span className="rounded-full bg-os-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-os-accent">
                  PR: {w.pr}
                </span>
              )}
            </div>
          ))}

        {tab === "plans" &&
          data.plans.map((pl) => (
            <div key={pl.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
              <div>
                <div className="font-semibold text-os-text">{pl.planName}</div>
                <div className="text-os-muted">
                  {formatDateIST(pl.start)} → {formatDateIST(pl.end)} · {pl.status}
                </div>
              </div>
              <span className="text-[11px] font-medium text-os-secondary">
                {pl.status === "active" ? "Current plan" : pl.status}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
