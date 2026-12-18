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
  Target,
  Timer,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { currentPermissions, requireStaff } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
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
import { LEAD_STAGE_LABEL, LEAD_STAGES } from "@/lib/os/lead-schema";
import { TrendArea, SplitRing, TrendBars } from "@/components/os/charts";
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
  { name: "Rahul Verma", reason: "Absent for 5 days", action: "WhatsApp nudge", tone: "amber", href: "/owner/attendance" },
  { name: "Priya Singh", reason: "Weight plateau for 2 weeks", action: "Calories −100", tone: "blue", href: "/owner/members" },
  { name: "Amit Kumar", reason: "₹2,500 dues · 12 days overdue", action: "Call / Collect", tone: "red", href: "/owner/billing" },
  { name: "Neha Sahu", reason: "Plan expires in 3 days", action: "Renewal offer", tone: "green", href: "/owner/billing" },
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

const BAR_COLORS = [
  "var(--os-accent)",
  "var(--os-success)",
  "var(--os-warning)",
  "var(--os-accent-2)",
  "var(--os-danger)",
  "var(--os-accent-3)",
];

const DEMO_EXPENSES_MONTH = 96500;

const DEMO_LEAD_STAGE_COUNTS: Record<string, number> = {
  new: 10,
  contacted: 5,
  trial_booked: 1,
  trial_done: 2,
  negotiation: 3,
  joined: 41,
  lost: 2,
};

const DEMO_SOURCE = [
  { source: "walk-in", joins: 88 },
  { source: "Instagram", joins: 52 },
  { source: "referral", joins: 31 },
  { source: "Google", joins: 15 },
];

const DEMO_HEATMAP = [
  { day: "Mon", hour: 7, count: 28 }, { day: "Mon", hour: 8, count: 34 }, { day: "Mon", hour: 17, count: 30 }, { day: "Mon", hour: 18, count: 42 }, { day: "Mon", hour: 19, count: 38 }, { day: "Mon", hour: 20, count: 24 },
  { day: "Tue", hour: 7, count: 25 }, { day: "Tue", hour: 8, count: 30 }, { day: "Tue", hour: 17, count: 26 }, { day: "Tue", hour: 18, count: 35 }, { day: "Tue", hour: 19, count: 31 }, { day: "Tue", hour: 20, count: 20 },
  { day: "Wed", hour: 7, count: 24 }, { day: "Wed", hour: 8, count: 29 }, { day: "Wed", hour: 17, count: 28 }, { day: "Wed", hour: 18, count: 33 }, { day: "Wed", hour: 19, count: 44 }, { day: "Wed", hour: 20, count: 26 },
  { day: "Thu", hour: 7, count: 22 }, { day: "Thu", hour: 8, count: 27 }, { day: "Thu", hour: 17, count: 24 }, { day: "Thu", hour: 18, count: 30 }, { day: "Thu", hour: 19, count: 29 }, { day: "Thu", hour: 20, count: 18 },
  { day: "Fri", hour: 7, count: 26 }, { day: "Fri", hour: 8, count: 32 }, { day: "Fri", hour: 17, count: 34 }, { day: "Fri", hour: 18, count: 47 }, { day: "Fri", hour: 19, count: 41 }, { day: "Fri", hour: 20, count: 27 },
  { day: "Sat", hour: 8, count: 24 }, { day: "Sat", hour: 9, count: 26 }, { day: "Sat", hour: 10, count: 30 }, { day: "Sat", hour: 17, count: 35 }, { day: "Sat", hour: 18, count: 40 }, { day: "Sat", hour: 19, count: 33 },
  { day: "Sun", hour: 8, count: 14 }, { day: "Sun", hour: 9, count: 18 }, { day: "Sun", hour: 10, count: 20 }, { day: "Sun", hour: 11, count: 12 },
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function hourLabel(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}–${h12 + 1} ${suffix}`;
}

const CARD = "os-card overflow-hidden";
const CARD_HEAD =
  "flex items-center justify-between gap-3 border-b border-os-line px-5 py-4";
const CARD_TITLE =
  "text-[13px] font-semibold tracking-[-0.01em] text-os-text";

export default async function OwnerDashboardPage() {
  const user = await requireStaff();
  const perms = await currentPermissions(user);
  const canRevenue = hasPermission({ role: user.role, perms }, "reports.revenue");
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
  let activeMembers = 175;
  let expiringCount = 9;
  let expiredCount = 6;
  let attention: typeof DEMO_ATTENTION = DEMO_ATTENTION;
  let expiring = DEMO_EXPIRING;
  let followUps = 4;
  let trialsBooked = 1;
  let trend = DEMO_TREND;
  let byMode = DEMO_MODE;
  let expensesMonth = DEMO_EXPENSES_MONTH;
  let leadStageCounts: Record<string, number> = { ...DEMO_LEAD_STAGE_COUNTS };
  let leadTotal = 64;
  let leadJoined = 41;
  let leadConversion = 64;
  let sourceBreakdown = DEMO_SOURCE;
  let heatmap = DEMO_HEATMAP;
  let retention: number | null = 72;
  let newJoinsMonth = 23;
  let ptPacksCount = 2;
  let ptSessionsLeft = 10;
  let memberStatusCounts: Record<string, number> | null = null;
  let birthdays: BirthdayRow[] = [];
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    // Live gym: start from honest zeros so a failed query can never show
    // demo numbers while the header claims "Live data".
    todayCollection = 0;
    monthCollection = 0;
    duesPending = 0;
    duesCount = 0;
    checkinsToday = 0;
    insideNow = 0;
    newJoins = 0;
    totalMembers = 0;
    activeMembers = 0;
    expiringCount = 0;
    expiredCount = 0;
    followUps = 0;
    trialsBooked = 0;
    trend = [];
    byMode = [];
    expensesMonth = 0;
    leadTotal = 0;
    leadJoined = 0;
    leadConversion = 0;
    sourceBreakdown = [];
    heatmap = [];
    retention = null;
    newJoinsMonth = 0;
    ptPacksCount = 0;
    ptSessionsLeft = 0;
    attention = [];
    expiring = [];
    leadStageCounts = {};
    memberStatusCounts = {};
    birthdays = [];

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
      activeMembers = memberRows.filter((m) => (m.status || "active").toLowerCase() === "active").length;

      const in7 = memberRows.filter(
        (m) => m.planEnd && daysBetween(today, m.planEnd) >= 0 && daysBetween(today, m.planEnd) <= 7
      );
      const expiredRows = memberRows.filter((m) => m.planEnd && daysBetween(today, m.planEnd) < 0);
      newJoins = memberRows.filter((m) => m.joinedOn === today).length;
      expiringCount = in7.length;
      expiredCount = expiredRows.length;
      const urgentDues = dues.filter((d) => daysBetween(d.dueDate, today) >= 7);

      const items: typeof DEMO_ATTENTION = [];
      const waLink = (phone: string | null | undefined, text: string) =>
        phone
          ? `https://wa.me/91${phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`
          : null;
      absent.slice(0, 2).forEach((a) =>
        items.push({
          name: a.name,
          reason: a.daysSince === null ? "No check-ins recorded" : `${a.daysSince} days absent`,
          action: "WhatsApp nudge",
          tone: "amber",
          href:
            waLink(a.phone, `Hello ${a.name}, we missed you at the gym. Come back soon!`) ??
            `/owner/members/${a.id}`,
        })
      );
      urgentDues.slice(0, 2).forEach((d) =>
        items.push({
          name: d.memberName,
          reason: `${formatINR(Number(d.balance))} dues · ${daysBetween(d.dueDate, today)} days overdue`,
          action: "Call / Collect",
          tone: "red",
          href: `/owner/billing/invoices/${d.invoiceId}`,
        })
      );
      in7.slice(0, 2).forEach((m) =>
        items.push({
          name: m.name,
          reason: `Plan ${daysBetween(today, m.planEnd!)} days left`,
          action: "Renewal offer",
          tone: "green",
          href:
            waLink(m.phone, `Hello ${m.name}, your plan expires soon. Renew today and keep your streak!`) ??
            "/owner/billing",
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
            dues: due ? Number(due.balance) : 0,
          };
        });

      followUps = leadSum.followUps;
      trialsBooked = leadSum.byStage["trial_booked"] ?? 0;
      leadStageCounts = {};
      for (const stage of LEAD_STAGES) {
        leadStageCounts[stage] = leadSum.byStage[stage] ?? 0;
      }
      leadTotal = leadSum.total;
      leadJoined = leadSum.byStage["joined"] ?? 0;
      leadConversion =
        leadTotal > 0 ? Math.round((leadJoined / leadTotal) * 100) : 0;

      // Member health split (active / trial / frozen / ...)
      const statusCounts: Record<string, number> = {};
      for (const m of memberRows) {
        const key = (m.status || "active").toLowerCase();
        statusCounts[key] = (statusCounts[key] ?? 0) + 1;
      }
      memberStatusCounts = statusCounts;

      if (reports) {
        trend = reports.trend;
        byMode = reports.byMode;
        expensesMonth = reports.expensesMonth;
        sourceBreakdown = reports.sourceBreakdown;
        heatmap = reports.heatmap;
        retention = reports.retention;
        newJoinsMonth = reports.newJoinsMonth;
        ptPacksCount = reports.ptDue.length;
        ptSessionsLeft = reports.ptDue.reduce((s, p) => s + p.balance, 0);
        leadTotal = reports.leadTotal;
        leadJoined = reports.leadJoined;
        leadConversion = reports.leadConversion;
      }
      birthdays = bdays;
    } catch {
      // Keep the honest empty state above — a DB error must never show fake rows.
    }
    demo = false;
  }

  // Revenue figures are hidden from staff the owner denied revenue visibility.
  if (!canRevenue) {
    todayCollection = 0;
    monthCollection = 0;
    duesPending = 0;
    expensesMonth = 0;
    expiring = expiring.map((e) => ({ ...e, dues: 0 }));
    trend = trend.map((t) => ({ ...t, amount: 0 }));
    byMode = byMode.map((m) => ({ ...m, amount: 0 }));
    attention = attention.map((a) => ({
      ...a,
      reason: a.reason.replace(/₹[\d,]+/g, "dues"),
    }));
  }

  // ---- Derived dashboard insights (from existing queries, no extra calls) ----
  const profitMonth = monthCollection - expensesMonth;
  const profitMargin =
    monthCollection > 0 ? Math.round((profitMonth / monthCollection) * 100) : 0;
  const expenseRatio =
    monthCollection > 0
      ? Math.min(100, Math.round((expensesMonth / monthCollection) * 100))
      : 0;

  const trendTotal = trend.reduce((s, t) => s + t.amount, 0);
  const monthlyAvg = Math.round(trendTotal / Math.max(1, trend.length));
  const bestTrendMonth = trend.reduce(
    (best, t) => (t.amount > best.amount ? t : best),
    trend[0] ?? { label: "", amount: 0 }
  );
  const lastTrend = trend[trend.length - 1]?.amount ?? 0;
  const prevTrend = trend[trend.length - 2]?.amount ?? 0;
  const momGrowth = prevTrend > 0 ? Math.round(((lastTrend - prevTrend) / prevTrend) * 100) : 0;

  const modeTotal = byMode.reduce((s, m) => s + m.amount, 0);

  const leadPipeline = LEAD_STAGES.map((stage) => ({
    stage,
    label: LEAD_STAGE_LABEL[stage],
    count: leadStageCounts[stage] ?? 0,
  })).filter((s) => s.count > 0);
  const maxLeadStage = Math.max(1, ...leadPipeline.map((s) => s.count));

  const sourceTotal = sourceBreakdown.reduce((s, r) => s + r.joins, 0) || 1;
  const maxSource = Math.max(1, ...sourceBreakdown.map((r) => r.joins));

  const weekdayFootfall = WEEKDAYS.map((day) => ({
    label: day,
    count: heatmap.filter((h) => h.day === day).reduce((s, h) => s + h.count, 0),
  }));
  const totalVisits28d = weekdayFootfall.reduce((s, d) => s + d.count, 0);
  const busiestSlots = [...heatmap].sort((a, b) => b.count - a.count).slice(0, 4);
  const heatMax = Math.max(1, ...heatmap.map((h) => h.count));

  const memberStatusRows = memberStatusCounts
    ? Object.entries(memberStatusCounts)
        .map(([status, count]) => ({ status, count }))
        .sort((a, b) => b.count - a.count)
    : [
        { status: "active", count: totalMembers - 11 },
        { status: "trial", count: 7 },
        { status: "frozen", count: 4 },
      ].filter((r) => r.count > 0);

  const QUICK_ACTIONS = [
    { href: "/owner/members/new", label: "New member", desc: "Admission + invoice", icon: UserPlus },
    { href: "/owner/billing", label: "Collect payment", desc: "Dues & cash book", icon: IndianRupee },
    { href: "/owner/attendance/gate", label: "Gate screen", desc: "QR check-in", icon: QrCode },
    { href: "/owner/leads", label: "New enquiry", desc: "Add to pipeline", icon: Phone },
    { href: "/owner/messages", label: "Broadcast", desc: "WhatsApp/SMS queue", icon: MessageCircle },
    { href: "/owner/reports", label: "Reports", desc: "Collection & P&L", icon: TrendingUp },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow="THE FREAK GYM · SADAR · OWNER PANEL"
        title={
          <>
            Welcome back, <span className="text-os-accent">{firstName}</span>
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
          value={canRevenue ? formatINR(todayCollection) : "Hidden"}
          hint={canRevenue ? `Month ${formatINR(monthCollection)}` : "Revenue hidden by owner"}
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
          hint={`${insideNow} currently inside`}
          icon={QrCode}
          accent="text-os-accent"
          href="/owner/attendance"
          count={checkinsToday}
          live
        />
        <StatCard
          label="Active members"
          value={String(activeMembers)}
          hint={`${totalMembers} total · +${newJoins} joined today`}
          icon={Users}
          accent="text-os-accent"
          href="/owner/members"
          count={activeMembers}
          live
        />
        <StatCard
          label="Dues pending"
          value={canRevenue ? formatINR(duesPending) : "Hidden"}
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
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-blue-200/80 bg-gradient-to-br from-[#f0f7ff] via-[#e8f2ff] to-[#ffffff] p-6 text-slate-900 shadow-sm dark:border-transparent dark:from-[#0A3BFF] dark:via-[#0A8CFF] dark:to-[#00C8FF] dark:text-white dark:shadow-[0_24px_60px_-24px_rgba(10,140,255,0.65)] dark:ring-1 dark:ring-white/15 lg:col-span-5">
          <img
            src="/images/generated/dashboard-hero.jpg"
            alt="The Freak Gym"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15 mix-blend-multiply dark:opacity-25 dark:mix-blend-overlay"
          />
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
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100/80 px-3 py-1 text-[11px] font-semibold text-blue-900 backdrop-blur-sm dark:bg-white/15 dark:text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00C853] dark:bg-[#00E676]" />
                {insideNow} live on floor
              </span>
              <span className="text-[11px] font-medium text-slate-600 dark:text-white/90">
                {expiringCount} renewals due
              </span>
            </div>
            <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
              {checkinsToday} check-ins today
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-white/90">
              {checkinsToday === 0
                ? "Abhi koi gym me nahi hai. Gate screen kholo ya members ko reminder bhejo."
                : `${insideNow} members currently inside the gym.`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href="/owner/leads"
                className="rounded-full border border-slate-200 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-white dark:border-white/20 dark:bg-white/15 dark:text-white dark:hover:bg-white/25"
              >
                {followUps} follow-ups due
              </Link>
              <Link
                href="/owner/members?filter=expiring"
                className="rounded-full border border-slate-200 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-white dark:border-white/20 dark:bg-white/15 dark:text-white dark:hover:bg-white/25"
              >
                {expiringCount} renewals due
              </Link>
              <Link
                href="/owner/retention"
                className="rounded-full border border-slate-200 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-white dark:border-white/20 dark:bg-white/15 dark:text-white dark:hover:bg-white/25"
              >
                {expiredCount} win-backs ready
              </Link>
            </div>
          </div>

          <div className="relative mt-6 flex flex-wrap gap-2.5">
            <Link
              href="/owner/billing"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-os-accent-strong dark:bg-white dark:text-[#031018] dark:hover:bg-white/90"
            >
              Collect payment
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/owner/attendance/gate"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 backdrop-blur-sm transition hover:bg-slate-50 dark:border-white/25 dark:bg-white/15 dark:text-white dark:hover:bg-white/25"
            >
              <QrCode className="h-3.5 w-3.5" />
              Gate screen
            </Link>
          </div>
        </div>

        <div className={cn(CARD, "flex flex-col lg:col-span-7")}>
          <div className={CARD_HEAD}>
            <div>
              <h2 className={CARD_TITLE}>Collection trend</h2>
              <p className="text-[11px] text-os-muted">Last 6 months · {formatINR(monthCollection)} this month</p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                  momGrowth >= 0
                    ? "bg-os-success-soft text-os-success"
                    : "bg-os-danger-soft text-os-danger"
                )}
              >
                {momGrowth >= 0 ? "▲" : "▼"} {Math.abs(momGrowth)}% MoM
              </span>
              <Link
                href="/owner/reports"
                className="inline-flex items-center gap-1 text-[12px] font-medium text-os-accent hover:underline"
              >
                Full reports <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
          <div className="px-2 pt-3 pb-1">
            <TrendArea data={trend} format="inr" height={200} />
          </div>
          <div className="mt-auto grid grid-cols-3 gap-2 border-t border-os-line px-4 py-3.5 sm:gap-3 sm:px-5">
            {[
              { label: "6-month total", value: formatINR(trendTotal) },
              { label: "Monthly avg", value: formatINR(monthlyAvg) },
              { label: "Best month", value: formatINR(bestTrendMonth.amount) },
            ].map((s) => (
              <div key={s.label} className="min-w-0">
                <p className="text-[9px] tracking-wide text-os-muted uppercase sm:text-[10px]">{s.label}</p>
                <p className="mt-0.5 truncate text-[12px] font-semibold text-os-text tabular-nums sm:text-[14px]">{s.value}</p>
              </div>
            ))}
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
                Send reminders
              </Link>
              <Link href="/owner/attention" className="text-[12px] font-medium text-os-muted hover:text-os-text">
                View all →
              </Link>
            </div>
          </div>

          <div className="divide-y divide-os-line">
            {attention.length === 0 ? (
              <div className="px-5 py-10 text-center text-[12px] text-os-muted">
                <CheckCircle2 className="mx-auto mb-1.5 h-5 w-5 text-os-success" />
                Nothing needs attention right now.
              </div>
            ) : (
              attention.map((item, idx) => (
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
              ))
            )}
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
                    <span className="text-[10px] text-os-muted tabular-nums">
                      {modeTotal > 0 ? `${Math.round((m.amount / modeTotal) * 100)}%` : "0%"}
                    </span>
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
                      No plans expiring in the next 7 days.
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

      {/* Money · Leads · Sources */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* P&L snapshot */}
        <div className={cn(CARD, "flex flex-col lg:col-span-4")}>
          <div className={CARD_HEAD}>
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-os-success" />
              <div>
                <h2 className={CARD_TITLE}>Money snapshot</h2>
                <p className="text-[11px] text-os-muted">This month P&L</p>
              </div>
            </div>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                profitMargin >= 0
                  ? "bg-os-success-soft text-os-success"
                  : "bg-os-danger-soft text-os-danger"
              )}
            >
              {profitMargin >= 0 ? "+" : ""}{profitMargin}% margin
            </span>
          </div>
          <div className="flex flex-1 flex-col justify-center gap-4 p-5">
            {[
              { label: "Collection", value: monthCollection, bar: "bg-os-success", width: 100 },
              { label: "Expenses", value: expensesMonth, bar: "bg-os-danger", width: expenseRatio },
              { label: "Profit", value: profitMonth, bar: "bg-os-accent", width: Math.max(0, profitMargin) },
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
                <p className="mt-0.5 text-[16px] font-semibold text-os-warning tabular-nums">{formatINR(duesPending)}</p>
              </div>
            </div>
          </div>
          <Link
            href="/owner/reports"
            className="flex items-center justify-between border-t border-os-line px-5 py-3 text-[11px] font-medium text-os-accent hover:bg-os-raised/40"
          >
            Full P&L &amp; expenses
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Lead pipeline */}
        <div className={cn(CARD, "flex flex-col lg:col-span-4")}>
          <div className={CARD_HEAD}>
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-os-accent" />
              <div>
                <h2 className={CARD_TITLE}>Lead pipeline</h2>
                <p className="text-[11px] text-os-muted">Enquiry to joined</p>
              </div>
            </div>
            <span className="rounded-full bg-os-success-soft px-2 py-0.5 text-[11px] font-semibold text-os-success tabular-nums">
              {leadConversion}%
            </span>
          </div>
          <div className="flex flex-1 flex-col justify-center gap-2.5 p-5">
            {leadPipeline.length === 0 ? (
              <p className="text-center text-[12px] text-os-muted">No leads yet.</p>
            ) : (
              leadPipeline.map((s, i) => (
                <div key={s.stage}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-os-secondary">{s.label}</span>
                    <span className="font-semibold text-os-text tabular-nums">{s.count}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-os-inset">
                    <div
                      className="h-full rounded-full transition-[width] duration-700"
                      style={{
                        width: `${Math.max(3, Math.round((s.count / maxLeadStage) * 100))}%`,
                        backgroundColor: BAR_COLORS[i % BAR_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
          <Link
            href="/owner/leads"
            className="flex items-center justify-between border-t border-os-line px-5 py-3 text-[11px] font-medium text-os-accent hover:bg-os-raised/40"
          >
            <span>
              {leadJoined} joined / {leadTotal} total
            </span>
            <span className="inline-flex items-center gap-1">
              Pipeline <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        </div>

        {/* Admission source + member health */}
        <div className={cn(CARD, "flex flex-col lg:col-span-4")}>
          <div className={CARD_HEAD}>
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-os-accent-3" />
              <div>
                <h2 className={CARD_TITLE}>Admission source</h2>
                <p className="text-[11px] text-os-muted">Where members come from</p>
              </div>
            </div>
            <span className="rounded-full bg-os-raised px-2 py-0.5 text-[11px] font-medium text-os-muted tabular-nums">
              {sourceTotal} joins
            </span>
          </div>
          <div className="flex flex-1 flex-col justify-center gap-3 p-5">
            {sourceBreakdown.length === 0 ? (
              <p className="text-center text-[12px] text-os-muted">No source data</p>
            ) : (
              sourceBreakdown.slice(0, 4).map((s, i) => (
                <div key={s.source}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="capitalize text-os-secondary">{s.source}</span>
                    <span className="text-os-muted tabular-nums">
                      {s.joins} · {Math.round((s.joins / sourceTotal) * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-os-inset">
                    <div
                      className="h-full rounded-full transition-[width] duration-700"
                      style={{
                        width: `${Math.max(3, Math.round((s.joins / maxSource) * 100))}%`,
                        backgroundColor: BAR_COLORS[i % BAR_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              ))
            )}
            <div className="mt-1 flex flex-wrap gap-1.5 border-t border-os-line pt-3">
              {memberStatusRows.map((r) => (
                <span
                  key={r.status}
                  className="rounded-full border border-os-line bg-os-inset/50 px-2 py-0.5 text-[10px] font-medium text-os-secondary capitalize tabular-nums"
                >
                  {r.status} · {r.count}
                </span>
              ))}
              <span className="rounded-full border border-os-line bg-os-inset/50 px-2 py-0.5 text-[10px] font-medium text-os-secondary tabular-nums">
                {newJoinsMonth} new joins (month)
              </span>
            </div>
          </div>
          <Link
            href="/owner/reports"
            className="flex items-center justify-between border-t border-os-line px-5 py-3 text-[11px] font-medium text-os-accent hover:bg-os-raised/40"
          >
            Source &amp; retention detail
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Footfall + peak slots / retention */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className={cn(CARD, "flex flex-col lg:col-span-7")}>
          <div className={CARD_HEAD}>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-os-accent" />
              <div>
                <h2 className={CARD_TITLE}>Weekday footfall</h2>
                <p className="text-[11px] text-os-muted">Check-ins · last 28 days</p>
              </div>
            </div>
            <span className="rounded-full bg-os-raised px-2 py-0.5 text-[11px] font-medium text-os-muted tabular-nums">
              {totalVisits28d} visits
            </span>
          </div>
          <div className="p-4">
            <TrendBars data={weekdayFootfall} dataKey="count" height={190} color="var(--os-accent)" />
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-os-line px-5 py-3 text-[11px] text-os-muted">
            <span>
              Best day{" "}
              <span className="font-semibold text-os-text">
                {weekdayFootfall.reduce((a, b) => (b.count > a.count ? b : a), weekdayFootfall[0]).label}
              </span>
            </span>
            <Link href="/owner/attendance" className="font-medium text-os-accent hover:underline">
              Attendance →
            </Link>
          </div>
        </div>

        <div className={cn(CARD, "flex flex-col lg:col-span-5")}>
          <div className={CARD_HEAD}>
            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-os-warning" />
              <div>
                <h2 className={CARD_TITLE}>Peak slots &amp; retention</h2>
                <p className="text-[11px] text-os-muted">Rush windows · this month</p>
              </div>
            </div>
            {retention != null && (
              <span className="rounded-full bg-os-success-soft px-2 py-0.5 text-[11px] font-semibold text-os-success tabular-nums">
                {retention}% retained
              </span>
            )}
          </div>
          <div className="flex flex-1 flex-col justify-center gap-2.5 p-5">
            {busiestSlots.length === 0 ? (
              <p className="text-center text-[12px] text-os-muted">No check-in data yet.</p>
            ) : (
              busiestSlots.map((slot, i) => (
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
            <div className="mt-1 flex flex-wrap gap-1.5 border-t border-os-line pt-3 text-[10px]">
              <span className="rounded-full bg-os-success-soft px-2 py-0.5 font-medium text-os-success">
                {totalMembers} members
              </span>
              <span className="rounded-full bg-os-raised px-2 py-0.5 font-medium text-os-secondary tabular-nums">
                {ptPacksCount} PT packs · {ptSessionsLeft} sessions left
              </span>
              <span className="rounded-full bg-os-warning-soft px-2 py-0.5 font-medium text-os-warning tabular-nums">
                {expiringCount} expiring (7d)
              </span>
            </div>
          </div>
          <Link
            href="/owner/reports"
            className="flex items-center justify-between border-t border-os-line px-5 py-3 text-[11px] font-medium text-os-accent hover:bg-os-raised/40"
          >
            Heatmap &amp; best-time suggestion
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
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
