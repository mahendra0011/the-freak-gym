import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  IndianRupee,
  MessageCircle,
  Phone,
  Plus,
  QrCode,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { requireStaff } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { billingSummary, listDues } from "@/lib/os/billing";
import { attendanceSummary, listAbsentMembers } from "@/lib/os/attendance";
import { listMembers } from "@/lib/os/members";
import { leadSummary } from "@/lib/os/leads";
import { getReports } from "@/lib/os/reports";
import { getBirthdaysToday, type BirthdayRow } from "@/lib/os/attention";
import { formatINR, formatDateIST } from "@/lib/os/format";
import { daysBetween, todayIST } from "@/lib/os/membership";
import PageHeader, { LiveBadge } from "@/components/os/PageHeader";
import StatCard from "@/components/os/StatCard";
import { TrendArea, SplitRing } from "@/components/os/charts";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

const TONE: Record<string, string> = {
  amber: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  blue: "border-[#0a8cff]/30 bg-[#0a8cff]/10 text-[#7cc4ff]",
  red: "border-[#ff4d4d]/30 bg-[#ff4d4d]/10 text-[#ff8a8a]",
  green: "border-[#00e676]/30 bg-[#00e676]/10 text-[#7dffb8]",
};

const DEMO_TREND = [
  { label: "2026-07", amount: 121000 },
  { label: "2026-08", amount: 138500 },
  { label: "2026-09", amount: 129000 },
  { label: "2026-10", amount: 156000 },
  { label: "2026-11", amount: 171000 },
  { label: "2026-12", amount: 182000 },
];

const DEMO_MODE = [
  { label: "upi", amount: 98400 },
  { label: "cash", amount: 52300 },
  { label: "card", amount: 31300 },
];

const DEMO_ATTENTION = [
  { name: "Rahul Verma", reason: "5 din se absent", action: "WhatsApp nudge", tone: "amber", href: "/owner/attendance" },
  { name: "Priya Singh", reason: "Weight 2 hafte se same (plateau)", action: "Calories −100", tone: "blue", href: "/owner/members" },
  { name: "Amit Kumar", reason: "₹2,500 dues · 12 din overdue", action: "Call / Collect", tone: "red", href: "/owner/billing" },
  { name: "Neha Sahu", reason: "Plan 3 din me expire", action: "Renewal offer", tone: "green", href: "/owner/billing" },
];

const DEMO_EXPIRING = [
  { name: "Neha Sahu", plan: "FRK-0004", till: "2026-12-16", dues: 0 },
  { name: "Rohit Yadav", plan: "FRK-0005", till: "2026-12-18", dues: 1200 },
  { name: "Sana Khan", plan: "FRK-0006", till: "2026-12-19", dues: 0 },
  { name: "Vikas Patel", plan: "FRK-0007", till: "2026-12-20", dues: 800 },
];

const MODE_DOT = [
  "bg-os-accent",
  "bg-os-success",
  "bg-os-warning",
  "bg-os-danger",
];

const CARD = "os-card overflow-hidden";
const CARD_HEAD =
  "flex items-center justify-between gap-3 border-b border-os-line px-5 py-4";
const CARD_TITLE =
  "text-[13px] font-semibold tracking-[-0.01em] text-os-text";

export default async function OwnerDashboardPage() {
  const user = await requireStaff();
  const firstName = user.name.split(" ")[0] || "Owner";
  const today = todayIST();

  let todayCollection = 24500;
  let monthCollection = 182000;
  let duesPending = 38200;
  let duesCount = 14;
  let checkinsToday = 41;
  let insideNow = 12;
  let newJoins = 3;
  let totalMembers = 186;
  let expiringCount = 9;
  let expiredCount = 6;
  let attention: typeof DEMO_ATTENTION = DEMO_ATTENTION;
  let expiring = DEMO_EXPIRING;
  let followUps = 4;
  let trialsBooked = 1;
  let trend = DEMO_TREND;
  let byMode = DEMO_MODE;
  let birthdays: BirthdayRow[] = [];
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    try {
      const [billing, att, memberRows, absent, dues, leadSum, reports, bdays] = await Promise.all([
        billingSummary(user.gymId),
        attendanceSummary(user.gymId),
        listMembers(user.gymId),
        listAbsentMembers(user.gymId),
        listDues(user.gymId),
        leadSummary(user.gymId),
        getReports(user.gymId).catch(() => null),
        getBirthdaysToday(user.gymId).catch(() => [] as BirthdayRow[]),
      ]);

      todayCollection = billing.todayCollection;
      monthCollection = billing.monthCollection;
      duesPending = billing.duesPending;
      duesCount = billing.duesCount;
      checkinsToday = att.today;
      insideNow = att.inside;
      totalMembers = memberRows.length;

      const in7 = memberRows.filter(
        (m) => m.planEnd && daysBetween(today, m.planEnd) >= 0 && daysBetween(today, m.planEnd) <= 7
      );
      const expiredRows = memberRows.filter((m) => m.planEnd && daysBetween(today, m.planEnd) < 0);
      newJoins = memberRows.filter((m) => m.joinedOn === today).length;
      expiringCount = in7.length;
      expiredCount = expiredRows.length;
      const urgentDues = dues.filter((d) => daysBetween(d.dueDate, today) >= 7);

      const items: typeof DEMO_ATTENTION = [];
      absent.slice(0, 2).forEach((a) =>
        items.push({
          name: a.name,
          reason: a.daysSince === null ? "Kabhi check-in nahi kiya" : `${a.daysSince} din se absent`,
          action: "WhatsApp nudge",
          tone: "amber",
          href: "/owner/attendance",
        })
      );
      urgentDues.slice(0, 2).forEach((d) =>
        items.push({
          name: d.memberName,
          reason: `${formatINR(Number(d.total) - Number(d.paid))} dues · ${daysBetween(d.dueDate, today)} din overdue`,
          action: "Call / Collect",
          tone: "red",
          href: "/owner/billing",
        })
      );
      in7.slice(0, 2).forEach((m) =>
        items.push({
          name: m.name,
          reason: `Plan ${daysBetween(today, m.planEnd!)} din me expire`,
          action: "Renewal offer",
          tone: "green",
          href: "/owner/billing",
        })
      );
      if (items.length) attention = items;

      expiring = in7
        .slice()
        .sort((a, b) => (a.planEnd ?? "").localeCompare(b.planEnd ?? ""))
        .slice(0, 6)
        .map((m) => {
          const due = dues.find((d) => d.memberName === m.name);
          return {
            name: m.name,
            plan: m.memberCode,
            till: m.planEnd!,
            dues: due ? Math.max(0, Number(due.total) - Number(due.paid)) : 0,
          };
        });

      followUps = leadSum.followUps;
      trialsBooked = leadSum.byStage["trial_booked"] ?? 0;
      if (reports) {
        trend = reports.trend;
        byMode = reports.byMode;
      }
      birthdays = bdays;
      demo = false;
    } catch {
      // demo fallback
    }
  }

  const QUICK_ACTIONS = [
    { href: "/owner/members/new", label: "New member", desc: "Admission + invoice", icon: UserPlus },
    { href: "/owner/billing", label: "Collect payment", desc: "Dues & cash book", icon: IndianRupee },
    { href: "/owner/attendance/gate", label: "Gate screen", desc: "QR check-in", icon: QrCode },
    { href: "/owner/leads", label: "New enquiry", desc: "Pipeline me add karo", icon: Phone },
    { href: "/owner/messages", label: "Broadcast", desc: "WhatsApp/SMS queue", icon: MessageCircle },
    { href: "/owner/reports", label: "Reports", desc: "Collection & P&L", icon: TrendingUp },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow="THE FREAK GYM · SADAR · OWNER PANEL"
        title={
          <>
            Namaste, <span className="text-os-accent">{firstName}</span>
          </>
        }
        subtitle={`${formatDateIST(today)} · Sadar Main Road branch`}
        badge={<LiveBadge live={!demo} />}
        actions={
          <>
            <Link
              href="/owner/attendance/gate"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-os-success/30 bg-os-success/10 px-4 text-[12px] font-semibold text-os-success transition hover:bg-os-success/20"
            >
              <QrCode className="h-4 w-4" /> Gate screen
            </Link>
            <Link
              href="/owner/members/new"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] shadow-[0_8px_24px_-12px_var(--os-accent)] transition hover:bg-os-accent-strong"
            >
              <Plus className="h-4 w-4" /> Add member
            </Link>
          </>
        }
      />

      {/* Primary KPI Strip (4-col) */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Collection today"
          value={formatINR(todayCollection)}
          hint={`Month ${formatINR(monthCollection)}`}
          icon={IndianRupee}
          accent="text-os-success"
          href="/owner/billing"
          spark={trend.map((t) => t.amount)}
          count={todayCollection}
          countFormat="inr"
          live
        />
        <StatCard
          label="Check-ins today"
          value={String(checkinsToday)}
          hint={`${insideNow} abhi inside`}
          icon={QrCode}
          accent="text-os-accent"
          href="/owner/attendance"
          count={checkinsToday}
          live
        />
        <StatCard
          label="Active members"
          value={String(totalMembers)}
          hint={`+${newJoins} new joins today`}
          icon={Users}
          accent="text-os-accent"
          href="/owner/members"
          count={totalMembers}
          live
        />
        <StatCard
          label="Dues pending"
          value={formatINR(duesPending)}
          hint={`${duesCount} invoices · ${expiringCount} expiring`}
          icon={Wallet}
          accent="text-os-danger"
          href="/owner/billing"
          count={duesPending}
          countFormat="inr"
          live
        />
      </div>

      {/* Hero Control Card (5 cols) + Collection Trend (7 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A3BFF] via-[#0A8CFF] to-[#00C8FF] p-6 text-white shadow-[0_24px_60px_-24px_rgba(10,140,255,0.65)] ring-1 ring-white/15 lg:col-span-5">
          <span
            aria-hidden
            className="pointer-events-none absolute -top-28 -right-20 h-64 w-64 rounded-full bg-white/25 blur-3xl"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-[#7A5CFF]/40 blur-3xl"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.7) 1px, transparent 1px)",
              backgroundSize: "32px 32px",
            }}
          />
          <div className="relative">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00E676]" />
                {insideNow} live on floor
              </span>
              <span className="text-[11px] font-medium text-white/80">
                {expiringCount} renewals due
              </span>
            </div>
            <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">
              {checkinsToday} check-ins today
            </h2>
            <p className="mt-2 text-sm text-white/85">
              {followUps} lead follow-ups due · {trialsBooked} trial booked · {expiredCount} expired win-backs ready.
            </p>
          </div>

          <div className="relative mt-6 flex flex-wrap gap-2.5">
            <Link
              href="/owner/billing"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-semibold text-[#031018] shadow-sm transition hover:bg-white/90"
            >
              Collect payment
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/owner/attendance/gate"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-4 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/25"
            >
              <QrCode className="h-3.5 w-3.5" />
              Gate screen
            </Link>
          </div>
        </div>

        <div className={cn(CARD, "lg:col-span-7")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Collection trend</h2>
              <p className="text-[11px] text-os-muted">Last 6 months · {formatINR(monthCollection)} this month</p>
            </div>
            <Link
              href="/owner/reports"
              className="inline-flex items-center gap-1 text-[12px] font-medium text-os-accent hover:underline"
            >
              Full reports <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="p-5">
            <TrendArea data={trend} />
          </div>
        </div>
      </div>

      {/* Needs Attention (7 cols) + Today's Pulse (5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className={cn(CARD, "lg:col-span-7")}>
          <div className={CARD_HEAD}>
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-os-warning" />
              <h2 className={CARD_TITLE}>Needs attention</h2>
              <span className="rounded-full bg-os-danger/15 px-2 py-0.5 text-[11px] font-semibold text-os-danger">
                {attention.length}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/owner/messages" className="text-[12px] font-medium text-os-accent hover:underline">
                Nudge all
              </Link>
              <Link href="/owner/attention" className="text-[12px] font-medium text-os-muted hover:text-os-text">
                Saari list →
              </Link>
            </div>
          </div>

          <div className="divide-y divide-os-line">
            {attention.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="flex flex-col justify-between gap-2 px-5 py-3.5 transition hover:bg-os-raised/40 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-os-line bg-os-raised text-xs font-semibold text-os-secondary">
                    {item.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)}
                  </div>
                  <div>
                    <div className="text-[13px] font-semibold text-os-text">{item.name}</div>
                    <div className="text-[12px] text-os-muted">{item.reason}</div>
                  </div>
                </div>
                <Link
                  href={item.href}
                  className={cn(
                    "inline-flex items-center gap-1 self-start rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-90 sm:self-center",
                    TONE[item.tone] ?? TONE.blue
                  )}
                >
                  {item.action}
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
            ))}
          </div>
        </div>

        <div className={cn(CARD, "flex flex-col lg:col-span-5")}>
          <div className={CARD_HEAD}>
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-os-accent" />
              <h2 className={CARD_TITLE}>Today&apos;s pulse</h2>
            </div>
            <span className="text-[11px] text-os-muted">{insideNow} inside</span>
          </div>
          <div className="grid flex-1 auto-rows-fr grid-cols-2 gap-3 p-5">
            <Link
              href="/owner/leads"
              className="rounded-xl border border-os-line bg-os-inset/60 p-3.5 transition hover:border-os-accent/40"
            >
              <div className="text-[11px] text-os-muted">Follow-ups due</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-os-text">{followUps}</div>
            </Link>
            <Link
              href="/owner/leads"
              className="rounded-xl border border-os-line bg-os-inset/60 p-3.5 transition hover:border-os-accent/40"
            >
              <div className="text-[11px] text-os-muted">Trials booked</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-os-text">{trialsBooked}</div>
            </Link>
            <Link
              href="/owner/billing"
              className="rounded-xl border border-os-line bg-os-inset/60 p-3.5 transition hover:border-os-accent/40"
            >
              <div className="text-[11px] text-os-muted">Expiring (7d)</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-os-warning">{expiringCount}</div>
            </Link>
            <Link
              href="/owner/attention"
              className="rounded-xl border border-os-line bg-os-inset/60 p-3.5 transition hover:border-os-accent/40"
            >
              <div className="text-[11px] text-os-muted">Expired win-back</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-os-danger">{expiredCount}</div>
            </Link>
          </div>
          {birthdays.length > 0 && (
            <div className="border-t border-os-line px-5 py-3 text-[12px] text-os-secondary">
              🎂 Birthdays today: {birthdays.map((b) => b.name).join(", ")}
            </div>
          )}
        </div>
      </div>

      {/* Collection by Mode (4 cols) + Expiring Soon Table (8 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className={cn(CARD, "lg:col-span-4")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Collection by mode</h2>
              <p className="text-[11px] text-os-muted">This month split</p>
            </div>
            <Link href="/owner/billing" className="text-[12px] font-medium text-os-accent hover:underline">
              Billing →
            </Link>
          </div>
          <div className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs text-os-muted">Total</span>
              <span className="text-lg font-semibold tabular-nums text-os-text">{formatINR(monthCollection)}</span>
            </div>
            <SplitRing data={byMode} />
            <div className="mt-4 space-y-2">
              {byMode.map((m, i) => (
                <div key={m.label} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className={cn("h-2 w-2 rounded-full", MODE_DOT[i % MODE_DOT.length])} />
                    <span className="uppercase text-os-secondary">{m.label}</span>
                  </div>
                  <span className="font-semibold tabular-nums text-os-text">{formatINR(m.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className={cn(CARD, "flex flex-col lg:col-span-8")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Expiring soon</h2>
              <p className="text-[11px] text-os-muted">Next 7 days renewals</p>
            </div>
            <Link href="/owner/billing" className="text-[12px] font-medium text-os-accent hover:underline">
              All renewals →
            </Link>
          </div>
          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-os-line bg-os-inset/50 text-[11px] font-semibold uppercase tracking-wider text-os-muted">
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">ID</th>
                  <th className="px-5 py-3">Valid till</th>
                  <th className="px-5 py-3">Dues</th>
                  <th className="px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-os-line">
                {expiring.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-os-muted">
                      <CheckCircle2 className="mx-auto mb-1.5 h-5 w-5 text-os-success" />
                      Agle 7 din me koi plan expire nahi ho raha.
                    </td>
                  </tr>
                ) : (
                  expiring.map((row) => (
                    <tr key={row.plan} className="transition hover:bg-os-raised/40">
                      <td className="px-5 py-3 font-semibold text-os-text">{row.name}</td>
                      <td className="px-5 py-3 font-mono text-os-muted">{row.plan}</td>
                      <td className="px-5 py-3 text-os-secondary">{formatDateIST(row.till)}</td>
                      <td className="px-5 py-3 font-medium tabular-nums">
                        {row.dues > 0 ? (
                          <span className="text-os-danger">{formatINR(row.dues)}</span>
                        ) : (
                          <span className="text-os-success">Nil</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <Link
                          href="/owner/billing"
                          className="rounded-lg border border-os-line bg-os-raised/60 px-2.5 py-1 text-[11px] font-medium text-os-secondary transition hover:border-os-accent/40 hover:text-os-text"
                        >
                          Renew
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {expiring.length > 0 && (
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-os-line px-5 py-3 text-[11px]">
              <span className="text-os-muted">
                {expiring.length} renewals due this week
              </span>
              <span className="text-os-muted">
                Dues total{" "}
                <span className="font-semibold text-os-text tabular-nums">
                  {formatINR(expiring.reduce((sum, row) => sum + row.dues, 0))}
                </span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions Strip */}
      <div className={CARD}>
        <div className={CARD_HEAD}>
          <h2 className={CARD_TITLE}>Quick actions</h2>
        </div>
        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 lg:grid-cols-6">
          {QUICK_ACTIONS.map((qa) => {
            const Icon = qa.icon;
            return (
              <Link
                key={qa.label}
                href={qa.href}
                className="group flex flex-col gap-2 rounded-xl border border-os-line bg-os-inset/50 p-3.5 transition hover:-translate-y-0.5 hover:border-os-accent/40 hover:bg-os-raised/60"
              >
                <Icon className="h-4 w-4 text-os-accent" />
                <div>
                  <div className="text-xs font-semibold text-os-text">{qa.label}</div>
                  <div className="text-[11px] text-os-muted">{qa.desc}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
