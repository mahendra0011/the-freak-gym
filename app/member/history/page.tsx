"use client";

import { useState } from "react";
import { CalendarClock, Dumbbell, IndianRupee, Layers } from "lucide-react";

type Tab = "checkins" | "payments" | "workouts" | "plans";

const CHECKINS = [
  { date: "14 Dec 2026", time: "6:42 PM", method: "QR Gate", status: "Checked in" },
  { date: "13 Dec 2026", time: "7:05 PM", method: "QR Gate", status: "Checked in" },
  { date: "11 Dec 2026", time: "6:50 PM", method: "Manual", status: "Checked in" },
];

const PAYMENTS = [
  { id: "FRK-REC-482910", date: "20 Nov 2026", plan: "Quarterly Plan", amount: "₹3,500", mode: "UPI", status: "Paid" },
  { id: "FRK-REC-319044", date: "20 Aug 2026", plan: "Quarterly Plan", amount: "₹3,500", mode: "Cash", status: "Paid" },
];

const WORKOUTS = [
  { date: "14 Dec 2026", title: "Upper A — Chest + Back", volume: "6,420 kg", pr: "Bench Press 80 kg" },
  { date: "13 Dec 2026", title: "Lower A — Quads + Hamstrings", volume: "8,150 kg", pr: "Squat 110 kg" },
];

const PLANS = [
  { date: "20 Nov 2026", event: "Renewed Quarterly Plan", validTill: "20 Feb 2027" },
  { date: "20 Aug 2026", event: "Joined The Freak Gym", validTill: "20 Nov 2026" },
];

export default function MemberHistoryPage() {
  const [tab, setTab] = useState<Tab>("checkins");

  const tabs: { id: Tab; label: string; icon: typeof CalendarClock }[] = [
    { id: "checkins", label: "Check-ins", icon: CalendarClock },
    { id: "payments", label: "Payments", icon: IndianRupee },
    { id: "workouts", label: "Workouts & PRs", icon: Dumbbell },
    { id: "plans", label: "Plans & Freezes", icon: Layers },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-os-text">Activity History</h1>
        <p className="mt-1 text-xs text-os-muted">
          Your complete check-ins, payment receipts, workout PRs, and plan timeline.
        </p>
      </div>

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

      <div className="rounded-2xl border border-os-line bg-os-surface divide-y divide-os-line">
        {tab === "checkins" &&
          CHECKINS.map((c, i) => (
            <div key={i} className="flex items-center justify-between px-5 py-3.5 text-xs">
              <div>
                <div className="font-semibold text-os-text">{c.date} · {c.time}</div>
                <div className="text-os-muted">{c.method}</div>
              </div>
              <span className="rounded-full bg-os-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-os-success">
                {c.status}
              </span>
            </div>
          ))}

        {tab === "payments" &&
          PAYMENTS.map((p) => (
            <div key={p.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
              <div>
                <div className="font-semibold text-os-text">{p.plan} · {p.amount}</div>
                <div className="font-mono text-[11px] text-os-muted">{p.id} · {p.date} · {p.mode}</div>
              </div>
              <span className="rounded-full bg-os-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-os-success">
                {p.status}
              </span>
            </div>
          ))}

        {tab === "workouts" &&
          WORKOUTS.map((w, i) => (
            <div key={i} className="flex items-center justify-between px-5 py-3.5 text-xs">
              <div>
                <div className="font-semibold text-os-text">{w.title}</div>
                <div className="text-os-muted">{w.date} · Volume {w.volume}</div>
              </div>
              <span className="rounded-full bg-os-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-os-accent">
                PR: {w.pr}
              </span>
            </div>
          ))}

        {tab === "plans" &&
          PLANS.map((pl, i) => (
            <div key={i} className="flex items-center justify-between px-5 py-3.5 text-xs">
              <div>
                <div className="font-semibold text-os-text">{pl.event}</div>
                <div className="text-os-muted">{pl.date}</div>
              </div>
              <span className="text-[11px] font-medium text-os-secondary">
                Valid till {pl.validTill}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
