import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  IndianRupee,
  Phone,
  QrCode,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { requireStaff } from "@/lib/auth/session";
import { formatINR, formatDateIST } from "@/lib/os/format";
import { todayIST } from "@/lib/os/membership";

export const metadata: Metadata = { title: "Dashboard" };

const KPIS = [
  {
    label: "Today's collection",
    value: formatINR(24500),
    hint: "12 payments",
    icon: IndianRupee,
    accent: "text-[#00e676]",
  },
  {
    label: "New joins",
    value: "3",
    hint: "this week 11",
    icon: UserPlus,
    accent: "text-[#0a8cff]",
  },
  {
    label: "Check-ins today",
    value: "41",
    hint: "peak 7-8 pm",
    icon: QrCode,
    accent: "text-[#7cc4ff]",
  },
  {
    label: "Expiring in 7 days",
    value: "9",
    hint: "3 unpaid",
    icon: CalendarClock,
    accent: "text-amber-400",
  },
  {
    label: "Expired",
    value: "6",
    hint: "win-back list",
    icon: AlertTriangle,
    accent: "text-[#ff4d4d]",
  },
  {
    label: "Dues pending",
    value: formatINR(38200),
    hint: "14 invoices",
    icon: TrendingUp,
    accent: "text-[#0a8cff]",
  },
];

const ATTENTION = [
  {
    name: "Rahul Verma",
    reason: "5 din se absent",
    action: "WhatsApp nudge",
    tone: "amber",
  },
  {
    name: "Priya Singh",
    reason: "Weight 2 hafte se same (plateau)",
    action: "Calories −100",
    tone: "blue",
  },
  {
    name: "Amit Kumar",
    reason: "₹2,500 dues · 12 din overdue",
    action: "Call",
    tone: "red",
  },
  {
    name: "Neha Sahu",
    reason: "Plan 3 din me expire",
    action: "Renewal offer",
    tone: "green",
  },
] as const;

const EXPIRING = [
  { name: "Neha Sahu", plan: "3 Months", till: "2026-12-16", dues: 0 },
  { name: "Rohit Yadav", plan: "Monthly", till: "2026-12-18", dues: 1200 },
  { name: "Sana Khan", plan: "6 Months", till: "2026-12-19", dues: 0 },
  { name: "Vikas Patel", plan: "Monthly", till: "2026-12-20", dues: 800 },
];

const TONE: Record<string, string> = {
  amber: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  blue: "border-[#0a8cff]/25 bg-[#0a8cff]/10 text-[#7cc4ff]",
  red: "border-[#ff4d4d]/25 bg-[#ff4d4d]/10 text-[#ff8a8a]",
  green: "border-[#00e676]/25 bg-[#00e676]/10 text-[#7dffb8]",
};

export default async function OwnerDashboardPage() {
  const user = await requireStaff();
  const firstName = user.name.split(" ")[0] || "Owner";

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-accent text-[10px] font-bold tracking-[0.22em] text-[#0a8cff] uppercase">
            THE FREAK GYM · SADAR
          </p>
          <h1 className="mt-1 font-display text-3xl uppercase sm:text-4xl">
            Namaste, {firstName}
          </h1>
          <p className="mt-1 text-xs text-white/40">
            {formatDateIST(todayIST())} · Branch: Sadar Main Road
          </p>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[10px] font-semibold tracking-wide text-white/50 uppercase">
          Demo data · DB connect pending
        </span>
      </div>

      {/* KPI grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {KPIS.map(({ label, value, hint, icon: Icon, accent }) => (
          <div
            key={label}
            className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-4 transition-colors hover:border-white/[0.14]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold tracking-wide text-white/40 uppercase">
                {label}
              </span>
              <Icon className={`h-4 w-4 ${accent}`} />
            </div>
            <p className="mt-3 font-display text-2xl leading-none tabular-nums">{value}</p>
            <p className="mt-1.5 text-[10px] text-white/35">{hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Needs attention */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] lg:col-span-2">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/70 uppercase">
                Needs Attention
              </h2>
            </div>
            <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] text-white/45">
              {ATTENTION.length} pending
            </span>
          </div>

          <ul className="divide-y divide-white/[0.05]">
            {ATTENTION.map((item) => (
              <li
                key={item.name}
                className="flex flex-wrap items-center gap-3 px-5 py-3.5"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-[11px] font-bold text-white/60">
                  {item.name
                    .split(" ")
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-white">
                    {item.name}
                  </p>
                  <p className="truncate text-[11px] text-white/40">{item.reason}</p>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-1 text-[10px] font-semibold whitespace-nowrap ${TONE[item.tone]}`}
                >
                  {item.action}
                </span>
              </li>
            ))}
          </ul>

          <div className="border-t border-white/[0.07] px-5 py-3">
            <Link
              href="/owner/members"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0a8cff] transition hover:text-[#7cc4ff]"
            >
              Saare members dekho <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Today */}
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13]">
          <div className="border-b border-white/[0.07] px-5 py-4">
            <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/70 uppercase">
              Today
            </h2>
          </div>
          <ul className="space-y-3 p-5 text-[13px]">
            {[
              { icon: Phone, label: "Follow-ups", value: "4", href: "/owner/leads" },
              { icon: CalendarClock, label: "Trials booked", value: "1", href: "/owner/leads" },
              { icon: CheckCircle2, label: "Renewals done", value: "2", href: "/owner/billing" },
              { icon: Users, label: "Birthdays", value: "2", href: "/owner/members" },
            ].map(({ icon: Icon, label, value, href }) => (
              <li key={label}>
                <Link
                  href={href}
                  className="flex items-center justify-between rounded-lg px-2 py-1.5 transition hover:bg-white/[0.04]"
                >
                  <span className="flex items-center gap-2.5 text-white/60">
                    <Icon className="h-4 w-4 text-[#0a8cff]" />
                    {label}
                  </span>
                  <span className="font-display text-lg text-white tabular-nums">{value}</span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="border-t border-white/[0.07] p-4">
            <Link
              href="/owner/attendance"
              className="flex items-center justify-center gap-2 rounded-lg border border-[#0a8cff]/30 bg-[#0a8cff]/10 py-2.5 text-[12px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/20"
            >
              <QrCode className="h-4 w-4" />
              Reception Check-in Screen
            </Link>
          </div>
        </div>
      </div>

      {/* Expiring table */}
      <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/70 uppercase">
            Expiring Soon
          </h2>
          <span className="text-[10px] text-white/35">next 7 days</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <thead className="text-[10px] tracking-wide text-white/35 uppercase">
              <tr className="border-b border-white/[0.05]">
                <th className="px-5 py-2.5 font-medium">Member</th>
                <th className="px-5 py-2.5 font-medium">Plan</th>
                <th className="px-5 py-2.5 font-medium">Valid till</th>
                <th className="px-5 py-2.5 font-medium">Dues</th>
                <th className="px-5 py-2.5 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {EXPIRING.map((row) => (
                <tr key={row.name} className="transition-colors hover:bg-white/[0.02]">
                  <td className="px-5 py-3 font-medium text-white">{row.name}</td>
                  <td className="px-5 py-3 text-white/50">{row.plan}</td>
                  <td className="px-5 py-3 text-white/50 tabular-nums">
                    {formatDateIST(row.till)}
                  </td>
                  <td className="px-5 py-3 tabular-nums">
                    {row.dues > 0 ? (
                      <span className="text-[#ff8a8a]">{formatINR(row.dues)}</span>
                    ) : (
                      <span className="text-[#00e676]">Nil</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <Link
                      href="/owner/billing"
                      className="rounded-md border border-white/10 px-2.5 py-1 text-[11px] text-white/60 transition hover:border-[#0a8cff]/40 hover:text-white"
                    >
                      Renew
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
