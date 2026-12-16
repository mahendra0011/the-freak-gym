"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Cake,
  Calendar,
  CalendarCheck,
  CalendarClock,
  Dumbbell,
  IndianRupee,
  ShieldBan,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { formatDateIST, formatINR } from "@/lib/os/format";
import type { MemberListRow } from "@/lib/os/members";
import type { OwnerOverviewData } from "@/lib/os/overview";
import type { DueCardRow, SalesCardRow } from "@/lib/os/reports";
import MembersTable from "@/components/os/members/MembersTable";
import ReportsCardsTabs from "@/components/os/reports/ReportsCardsTabs";
import { cn } from "@/lib/utils";

type Tab = "membership" | "finance" | "attendance";

type PopupState =
  | { kind: "members"; title: string; status: string }
  | { kind: "sales"; title: string; initialTab: "sales" | "membership_dues" | "pt_dues" }
  | null;

export type MembershipCounts = {
  attendanceToday: number;
  birthdaysToday: number;
  expiringToday: number;
  ptExpiringToday: number;
  exp1_3: number;
  exp4_7: number;
  exp8_15: number;
  expired1_3: number;
  expired4_7: number;
  ptExp1_3: number;
  ptExp4_7: number;
  ptExp8_15: number;
  activeMembers: number;
  expiredMembers: number;
  totalMembers: number;
  blockedMembers: number;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function OwnerOverviewTabs({
  overview,
  counts,
  members,
  planNames = [],
  salesRows = [],
  dueCards = [],
  canRevenue = true,
}: {
  overview: OwnerOverviewData;
  counts: MembershipCounts;
  members?: MemberListRow[];
  planNames?: string[];
  salesRows?: SalesCardRow[];
  dueCards?: DueCardRow[];
  canRevenue?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("membership");
  const [finPeriod, setFinPeriod] = useState<"this_month" | "last_month">("this_month");
  const [selectedDate, setSelectedDate] = useState<string>(overview.today);
  const [popup, setPopup] = useState<PopupState>(null);
  const [modalContentReady, setModalContentReady] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!popup) {
      setModalContentReady(false);
      return;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setModalContentReady(true));
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopup(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.removeEventListener("keydown", onKey);
    };
  }, [popup]);

  const hasPopupData = Array.isArray(members);

  const calMap = useMemo(() => {
    const m = new Map<string, { count: number; members: string[] }>();
    for (const d of overview.calendarDays) {
      m.set(d.date, { count: d.count, members: d.members });
    }
    return m;
  }, [overview.calendarDays]);

  const calendarCells = useMemo(() => {
    const [y, m] = overview.today.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const offset = (first.getUTCDay() + 6) % 7;
    const cells: ({ day: number; date: string; count: number } | null)[] = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({ day, date, count: calMap.get(date)?.count ?? 0 });
    }
    return cells;
  }, [overview.today, calMap]);

  const maxCal = Math.max(1, ...overview.calendarDays.map((d) => d.count));
  const selectedInfo = calMap.get(selectedDate);

  const openMemberPopup = (title: string, status: string) => {
    setPopup({ kind: "members", title, status });
  };

  const RowLink = ({
    label,
    value,
    status,
    href,
    tone = "bg-os-accent-soft text-os-accent",
    icon: Icon = CalendarClock,
  }: {
    label: string;
    value: number;
    status?: string;
    href: string;
    tone?: string;
    icon?: typeof CalendarClock;
  }) => {
    const inner = (
      <>
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
              tone
            )}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
          <span className="truncate text-[12px] font-medium text-os-text">{label}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-[14px] font-bold text-os-text tabular-nums">
          {value}
          <ArrowRight className="h-3.5 w-3.5 text-os-muted transition group-hover:translate-x-0.5 group-hover:text-os-accent" />
        </span>
      </>
    );

    if (hasPopupData && status) {
      return (
        <button
          type="button"
          onClick={() => openMemberPopup(label, status)}
          className="group flex w-full items-center justify-between gap-3 rounded-xl border border-os-line/70 bg-os-inset px-3.5 py-2.5 text-left transition hover:border-os-accent/40"
        >
          {inner}
        </button>
      );
    }

    return (
      <Link
        href={href}
        className="group flex items-center justify-between gap-3 rounded-xl border border-os-line/70 bg-os-inset px-3.5 py-2.5 transition hover:border-os-accent/40"
      >
        {inner}
      </Link>
    );
  };

  return (
    <>
      <div className="rounded-2xl border border-os-line bg-os-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-os-line pb-3">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.16em] text-os-muted uppercase">
              The Freak Gym
            </p>
            <p className="text-sm font-semibold text-os-text">
              {formatDateIST(overview.today)}
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-os-line bg-os-inset p-1">
            {[
              { id: "membership" as Tab, label: "Membership", icon: Users },
              { id: "finance" as Tab, label: "Finance", icon: Wallet },
              { id: "attendance" as Tab, label: "Attendance", icon: CalendarCheck },
            ].map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold transition",
                    active
                      ? "bg-os-accent text-white"
                      : "text-os-muted hover:text-os-text"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {tab === "membership" && (
          <div className="mt-4 space-y-4">
            <div>
              <p className="mb-2.5 flex items-center gap-1.5 text-[12px] font-semibold text-os-text">
                <Calendar className="h-3.5 w-3.5 text-os-accent" />
                Today — {formatDateIST(overview.today)}
              </p>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  {
                    label: "Attendance",
                    value: counts.attendanceToday,
                    href: "/owner/attendance",
                    status: undefined,
                    icon: UserCheck,
                    tone: "bg-os-accent-soft text-os-accent",
                  },
                  {
                    label: "Birthdays",
                    value: counts.birthdaysToday,
                    href: "/owner/members?status=birthday_today",
                    status: "birthday_today",
                    icon: Cake,
                    tone: "bg-amber-400/15 text-amber-300",
                  },
                  {
                    label: "Membership Expiring Today",
                    value: counts.expiringToday,
                    href: "/owner/members?status=expiring_today",
                    status: "expiring_today",
                    icon: CalendarClock,
                    tone: "bg-rose-500/15 text-rose-400",
                  },
                  {
                    label: "PT Plan Expiring Today",
                    value: counts.ptExpiringToday,
                    href: "/owner/members?status=pt_expiring_today",
                    status: "pt_expiring_today",
                    icon: Dumbbell,
                    tone: "bg-rose-500/15 text-rose-400",
                  },
                ].map((c) => {
                  const Icon = c.icon;
                  const body = (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-medium text-os-secondary">
                          {c.label}
                        </span>
                        <span
                          className={cn(
                            "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                            c.tone
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-2xl font-bold text-os-text tabular-nums">
                          {c.value}
                        </span>
                        <ArrowRight className="h-4 w-4 text-os-muted transition group-hover:translate-x-0.5 group-hover:text-os-accent" />
                      </div>
                    </>
                  );

                  if (hasPopupData && c.status) {
                    return (
                      <button
                        key={c.label}
                        type="button"
                        onClick={() => openMemberPopup(c.label, c.status!)}
                        className="group flex flex-col justify-between rounded-xl border border-os-line bg-os-inset p-3.5 text-left transition hover:border-os-accent/50"
                      >
                        {body}
                      </button>
                    );
                  }

                  return (
                    <Link
                      key={c.label}
                      href={c.href}
                      className="group flex flex-col justify-between rounded-xl border border-os-line bg-os-inset p-3.5 transition hover:border-os-accent/50"
                    >
                      {body}
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-os-line bg-os-inset/40 p-3.5">
                <p className="text-[12px] font-semibold text-os-text">
                  Attendance — {overview.monthLabel}
                </p>
                <RowLink
                  label="Monthly Check-ins"
                  value={overview.monthlyCheckins}
                  href="/owner/attendance"
                  icon={CalendarCheck}
                />
                <RowLink
                  label="Unique Members Attended"
                  value={overview.uniqueAttended}
                  href="/owner/attendance"
                  icon={Users}
                />
              </div>

              <div className="space-y-2 rounded-xl border border-os-line bg-os-inset/40 p-3.5">
                <p className="text-[12px] font-semibold text-os-text">
                  Membership Expiry
                </p>
                <RowLink
                  label="Expiring (1–3d)"
                  value={counts.exp1_3}
                  status="expiring_1_3"
                  href="/owner/members?status=expiring_1_3"
                  tone="bg-rose-500/15 text-rose-400"
                />
                <RowLink
                  label="Expiring (4–7d)"
                  value={counts.exp4_7}
                  status="expiring_4_7"
                  href="/owner/members?status=expiring_4_7"
                  tone="bg-amber-400/15 text-amber-300"
                />
                <RowLink
                  label="Expiring (8–15d)"
                  value={counts.exp8_15}
                  status="expiring_8_15"
                  href="/owner/members?status=expiring_8_15"
                  tone="bg-amber-400/15 text-amber-300"
                />
              </div>

              <div className="space-y-2 rounded-xl border border-os-line bg-os-inset/40 p-3.5">
                <p className="text-[12px] font-semibold text-os-text">
                  Membership Expired Recently
                </p>
                <RowLink
                  label="Expired (1–3d ago)"
                  value={counts.expired1_3}
                  status="expired_1_3"
                  href="/owner/members?status=expired_1_3"
                  tone="bg-rose-500/15 text-rose-400"
                />
                <RowLink
                  label="Expired (4–7d ago)"
                  value={counts.expired4_7}
                  status="expired_4_7"
                  href="/owner/members?status=expired_4_7"
                  tone="bg-rose-500/15 text-rose-400"
                />
              </div>

              <div className="space-y-2 rounded-xl border border-os-line bg-os-inset/40 p-3.5">
                <p className="text-[12px] font-semibold text-os-text">
                  PT Plan Expiry
                </p>
                <RowLink
                  label="Expiring (1–3d)"
                  value={counts.ptExp1_3}
                  status="pt_expiring_1_3"
                  href="/owner/members?status=pt_expiring_1_3"
                  icon={Dumbbell}
                  tone="bg-rose-500/15 text-rose-400"
                />
                <RowLink
                  label="Expiring (4–7d)"
                  value={counts.ptExp4_7}
                  status="pt_expiring_4_7"
                  href="/owner/members?status=pt_expiring_4_7"
                  icon={Dumbbell}
                  tone="bg-amber-400/15 text-amber-300"
                />
                <RowLink
                  label="Expiring (8–15d)"
                  value={counts.ptExp8_15}
                  status="pt_expiring_8_15"
                  href="/owner/members?status=pt_expiring_8_15"
                  icon={Dumbbell}
                />
              </div>

              <div className="space-y-2 rounded-xl border border-os-line bg-os-inset/40 p-3.5">
                <p className="text-[12px] font-semibold text-os-text">
                  Membership Overview
                </p>
                <RowLink
                  label="Active Members"
                  value={counts.activeMembers}
                  status="active"
                  href="/owner/members?status=active"
                  icon={UserCheck}
                  tone="bg-emerald-500/15 text-emerald-400"
                />
                <RowLink
                  label="Expired Members"
                  value={counts.expiredMembers}
                  status="expired"
                  href="/owner/members?status=expired"
                  icon={Users}
                  tone="bg-rose-500/15 text-rose-400"
                />
                <RowLink
                  label="Total Members"
                  value={counts.totalMembers}
                  status="all"
                  href="/owner/members"
                  icon={Users}
                />
                <RowLink
                  label="Blocked Members"
                  value={counts.blockedMembers}
                  status="blocked"
                  href="/owner/members?status=blocked"
                  icon={ShieldBan}
                  tone="bg-rose-500/15 text-rose-400"
                />
              </div>

              <div className="space-y-2 rounded-xl border border-os-line bg-os-inset/40 p-3.5">
                <p className="text-[12px] font-semibold text-os-text">
                  PT Plan Overview
                </p>
                <RowLink
                  label="Active PT Plans"
                  value={overview.ptActive}
                  status="pt_active"
                  href="/owner/members?status=pt_active"
                  icon={Dumbbell}
                  tone="bg-emerald-500/15 text-emerald-400"
                />
                <RowLink
                  label="Expired PT Plans"
                  value={overview.ptExpired}
                  status="pt_expired"
                  href="/owner/members?status=pt_expired"
                  icon={Dumbbell}
                  tone="bg-rose-500/15 text-rose-400"
                />
                <RowLink
                  label="Total PT Plans"
                  value={overview.ptTotal}
                  status="pt_all"
                  href="/owner/members?status=pt_all"
                  icon={Dumbbell}
                />
              </div>
            </div>
          </div>
        )}

        {tab === "finance" && (
          <div className="mt-4 space-y-4">
            {(() => {
              const totalDueAll =
                overview.finance.totalMembershipDue +
                overview.finance.totalPtDue +
                overview.finance.totalServiceDue;
              const heroContent = (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-os-accent/35 bg-os-accent/20 text-os-accent shadow-[0_8px_24px_-8px_var(--os-accent)]">
                      <IndianRupee className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-os-secondary">
                        Today&apos;s Collection — {formatDateIST(overview.today)}
                      </p>
                      <p className="mt-0.5 text-2xl font-bold tracking-tight text-os-text tabular-nums sm:text-3xl">
                        {canRevenue ? formatINR(overview.finance.collectedToday) : "Hidden"}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 tabular-nums">
                      Month: {canRevenue ? formatINR(overview.finance.collectionMonth) : "—"}
                    </span>
                    <span className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 tabular-nums">
                      Dues: {canRevenue ? formatINR(totalDueAll) : "—"}
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-os-accent/30 bg-os-accent/15 text-os-accent">
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              );

              return hasPopupData ? (
                <button
                  type="button"
                  onClick={() => setPopup({ kind: "sales", title: "Sales", initialTab: "sales" })}
                  className="block w-full rounded-2xl border border-os-accent/30 bg-gradient-to-r from-[#0a8cff]/20 via-[#0a8cff]/10 to-emerald-500/10 p-4 text-left transition hover:border-os-accent/60 hover:shadow-[0_12px_32px_-16px_rgba(10,140,255,0.55)]"
                >
                  {heroContent}
                </button>
              ) : (
                <Link
                  href="/owner/reports?period=today"
                  className="block rounded-2xl border border-os-accent/30 bg-gradient-to-r from-[#0a8cff]/20 via-[#0a8cff]/10 to-emerald-500/10 p-4 transition hover:border-os-accent/60"
                >
                  {heroContent}
                </Link>
              );
            })()}

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2 rounded-2xl border border-os-line bg-os-inset/40 p-4">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-400">
                      <Wallet className="h-3.5 w-3.5" />
                    </span>
                    <p className="text-[12.5px] font-semibold text-os-text">
                      {finPeriod === "this_month"
                        ? `This Month (${overview.monthLabel})`
                        : "Last Month"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg border border-os-line bg-os-inset p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFinPeriod("this_month")}
                      className={cn(
                        "rounded-md px-2 py-0.5 font-medium transition",
                        finPeriod === "this_month"
                          ? "bg-os-accent text-[#031018]"
                          : "text-os-muted hover:text-os-text"
                      )}
                    >
                      This month
                    </button>
                    <button
                      type="button"
                      onClick={() => setFinPeriod("last_month")}
                      className={cn(
                        "rounded-md px-2 py-0.5 font-medium transition",
                        finPeriod === "last_month"
                          ? "bg-os-accent text-[#031018]"
                          : "text-os-muted hover:text-os-text"
                      )}
                    >
                      Last month
                    </button>
                  </div>
                </div>
                {[
                  {
                    label: finPeriod === "this_month" ? "Admission Fees This Month" : "Admission Fees Last Month",
                    val: finPeriod === "this_month" ? overview.finance.admissionMonth : overview.finance.admissionLastMonth,
                    tab: "sales" as const,
                    kind: "in" as const,
                  },
                  {
                    label: finPeriod === "this_month" ? "Collection This Month" : "Collection Last Month",
                    val: finPeriod === "this_month" ? overview.finance.collectionMonth : overview.finance.collectionLastMonth,
                    tab: "sales" as const,
                    kind: "in" as const,
                  },
                  {
                    label: finPeriod === "this_month" ? "Membership Due (This Month)" : "Membership Due (Last Month)",
                    val: finPeriod === "this_month" ? overview.finance.membershipDueMonth : overview.finance.membershipDueLastMonth,
                    tab: "membership_dues" as const,
                    kind: "due" as const,
                  },
                  {
                    label: finPeriod === "this_month" ? "PT Due (This Month)" : "PT Due (Last Month)",
                    val: finPeriod === "this_month" ? overview.finance.ptDueMonth : overview.finance.ptDueLastMonth,
                    tab: "pt_dues" as const,
                    kind: "due" as const,
                  },
                  {
                    label: finPeriod === "this_month" ? "Service Paid (This Month)" : "Service Paid (Last Month)",
                    val: finPeriod === "this_month" ? overview.finance.servicePaidMonth : overview.finance.servicePaidLastMonth,
                    tab: "sales" as const,
                    kind: "in" as const,
                  },
                  {
                    label: finPeriod === "this_month" ? "Service Due (This Month)" : "Service Due (Last Month)",
                    val: finPeriod === "this_month" ? overview.finance.serviceDueMonth : overview.finance.serviceDueLastMonth,
                    tab: null,
                    kind: "due" as const,
                  },
                  {
                    label: finPeriod === "this_month" ? "Current Month Expense" : "Last Month Expense",
                    val: finPeriod === "this_month" ? overview.finance.expenseMonth : overview.finance.expenseLastMonth,
                    tab: null,
                    kind: "out" as const,
                  },
                ].map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    disabled={!hasPopupData || !r.tab}
                    onClick={() =>
                      r.tab && setPopup({ kind: "sales", title: r.label, initialTab: r.tab })
                    }
                    className="flex w-full items-center justify-between rounded-xl border border-os-line/70 bg-os-inset px-3 py-2.5 text-left text-[12px] transition enabled:hover:border-os-accent/45 enabled:hover:bg-os-raised/70 disabled:cursor-default"
                  >
                    <span className="flex items-center gap-2 text-os-secondary">
                      <span
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          r.kind === "in"
                            ? "bg-emerald-400"
                            : r.kind === "due"
                              ? "bg-amber-400"
                              : "bg-rose-400"
                        )}
                      />
                      {r.label}
                    </span>
                    <span
                      className={cn(
                        "flex items-center gap-2 font-semibold tabular-nums",
                        r.val === 0
                          ? "text-os-muted"
                          : r.kind === "in"
                            ? "text-emerald-400"
                            : r.kind === "due"
                              ? "text-amber-300"
                              : "text-rose-400"
                      )}
                    >
                      {canRevenue ? formatINR(r.val) : "Hidden"}
                      {hasPopupData && r.tab && <ArrowRight className="h-3.5 w-3.5 text-os-muted" />}
                    </span>
                  </button>
                ))}
              </div>

              <div className="space-y-2 rounded-2xl border border-os-line bg-os-inset/40 p-4">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-os-accent/15 text-os-accent">
                      <IndianRupee className="h-3.5 w-3.5" />
                    </span>
                    <p className="text-[12.5px] font-semibold text-os-text">
                      Financial Summary
                    </p>
                  </div>
                  <span className="rounded-md border border-os-line bg-os-inset px-2 py-0.5 text-[11px] font-medium text-os-muted">
                    All time
                  </span>
                </div>
                {[
                  { label: "Total Admission Fees", val: overview.finance.totalAdmission, tab: "sales" as const, kind: "in" as const },
                  { label: "Total Collected", val: overview.finance.totalCollected, tab: "sales" as const, kind: "in" as const },
                  { label: "Total Membership Due", val: overview.finance.totalMembershipDue, tab: "membership_dues" as const, kind: "due" as const },
                  { label: "Total PT Due", val: overview.finance.totalPtDue, tab: "pt_dues" as const, kind: "due" as const },
                  { label: "Total Service Paid", val: overview.finance.totalServicePaid, tab: "sales" as const, kind: "in" as const },
                  { label: "Total Service Due", val: overview.finance.totalServiceDue, tab: null, kind: "due" as const },
                  { label: "Total Expense", val: overview.finance.totalExpense, tab: null, kind: "out" as const },
                ].map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    disabled={!hasPopupData || !r.tab}
                    onClick={() =>
                      r.tab && setPopup({ kind: "sales", title: r.label, initialTab: r.tab })
                    }
                    className="flex w-full items-center justify-between rounded-xl border border-os-line/70 bg-os-inset px-3 py-2.5 text-left text-[12px] transition enabled:hover:border-os-accent/45 enabled:hover:bg-os-raised/70 disabled:cursor-default"
                  >
                    <span className="flex items-center gap-2 text-os-secondary">
                      <span
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          r.kind === "in"
                            ? "bg-emerald-400"
                            : r.kind === "due"
                              ? "bg-amber-400"
                              : "bg-rose-400"
                        )}
                      />
                      {r.label}
                    </span>
                    <span
                      className={cn(
                        "flex items-center gap-2 font-semibold tabular-nums",
                        r.val === 0
                          ? "text-os-muted"
                          : r.kind === "in"
                            ? "text-emerald-400"
                            : r.kind === "due"
                              ? "text-amber-300"
                              : "text-rose-400"
                      )}
                    >
                      {canRevenue ? formatINR(r.val) : "Hidden"}
                      {hasPopupData && r.tab && <ArrowRight className="h-3.5 w-3.5 text-os-muted" />}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <Link
                href="/owner/reports"
                className="os-btn os-btn-secondary os-btn-sm inline-flex items-center gap-1.5"
              >
                <IndianRupee className="h-3.5 w-3.5" /> Open full Reports
              </Link>
            </div>
          </div>
        )}

        {tab === "attendance" && (
          <div className="mt-4 grid gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-os-line bg-os-inset/40 p-4 lg:col-span-8">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold text-os-text">
                  {overview.monthLabel}
                </p>
                <p className="text-[11px] text-os-muted tabular-nums">
                  {overview.monthlyCheckins} check-ins
                </p>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-semibold text-os-muted">
                {WEEKDAYS.map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell, i) => {
                  if (!cell) return <div key={`empty-${i}`} className="h-12" />;
                  const intensity = cell.count / maxCal;
                  const isSel = selectedDate === cell.date;
                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => setSelectedDate(cell.date)}
                      className={cn(
                        "flex h-12 flex-col justify-between rounded-lg border p-1.5 text-left transition",
                        isSel
                          ? "border-os-accent ring-1 ring-os-accent"
                          : "border-os-line/70 hover:border-os-line-strong",
                        cell.count === 0
                          ? "bg-os-inset"
                          : intensity > 0.66
                            ? "bg-os-accent/35"
                            : intensity > 0.33
                              ? "bg-os-accent/20"
                              : "bg-os-accent/10"
                      )}
                    >
                      <span className="text-[10px] text-os-muted tabular-nums">
                        {cell.day}
                      </span>
                      {cell.count > 0 && (
                        <span className="self-end text-[11px] font-bold text-os-text tabular-nums">
                          {cell.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-os-line bg-os-inset/40 p-4 lg:col-span-4">
              <p className="text-sm font-semibold text-os-text">
                {formatDateIST(selectedDate)}
              </p>
              {selectedInfo && selectedInfo.count > 0 ? (
                <div className="mt-3 space-y-2">
                  <p className="text-[11px] text-os-secondary">
                    {selectedInfo.count} check-in{selectedInfo.count === 1 ? "" : "s"}
                  </p>
                  <ul className="space-y-1.5">
                    {selectedInfo.members.slice(0, 12).map((name) => (
                      <li
                        key={name}
                        className="rounded-lg border border-os-line/60 bg-os-inset px-2.5 py-1.5 text-[12px] text-os-text"
                      >
                        {name}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-3 text-[12px] text-os-muted">
                  No check-ins on this day.
                </p>
              )}
              <Link
                href="/owner/attendance"
                className="mt-4 inline-flex items-center gap-1 text-[11px] font-semibold text-os-accent hover:underline"
              >
                Open Attendance register <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Centered Viewport Portal Modal (Overview > Members / Overview > Sales) */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {popup && (
              <motion.div
                key="overview-modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => setPopup(null)}
                className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md sm:p-6"
                role="dialog"
                aria-modal="true"
              >
                <motion.div
                  key="overview-modal-panel"
                  initial={{ opacity: 0, scale: 0.94, y: 18 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.8 }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-os-line bg-os-bg shadow-[0_24px_80px_-16px_rgba(0,0,0,0.85)] will-change-transform"
                >
                  <div className="flex items-center justify-between border-b border-os-line bg-os-surface px-5 py-3.5">
                    <div className="flex items-center gap-2 text-[12px]">
                      <span className="text-os-muted">Overview</span>
                      <span className="text-os-muted">&gt;</span>
                      <span className="font-semibold text-os-text">{popup.title}</span>
                    </div>
                    <button
                      type="button"
                      aria-label="Close popup"
                      onClick={() => setPopup(null)}
                      className="rounded-lg p-1.5 text-os-muted transition hover:bg-os-inset hover:text-os-text active:scale-95"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div data-lenis-prevent className="overflow-y-auto overscroll-contain p-4 sm:p-6">
                    {!modalContentReady ? (
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <div
                            key={i}
                            className="h-36 animate-pulse rounded-2xl border border-os-line/60 bg-os-surface/70"
                          />
                        ))}
                      </div>
                    ) : (
                      <>
                        {popup.kind === "members" && members && (
                          <MembersTable
                            key={popup.status}
                            rows={members}
                            planNames={planNames}
                            initialStatus={popup.status}
                          />
                        )}

                        {popup.kind === "sales" && (
                          <div className="space-y-4">
                            <h2 className="text-xl font-bold text-os-text">Reports</h2>
                            <ReportsCardsTabs
                              key={popup.initialTab}
                              initialTab={popup.initialTab}
                              periodLabel="Today"
                              collectionPeriod={overview.finance.collectedToday}
                              salesRows={salesRows}
                              dueCards={dueCards}
                              exportLinks={[
                                {
                                  label: "Collection CSV",
                                  hint: "Today's collection",
                                  href: "/api/v1/reports/export?kind=collection&period=today",
                                },
                                {
                                  label: "Dues CSV",
                                  hint: "Pending member dues",
                                  href: "/api/v1/reports/export?kind=dues",
                                },
                              ]}
                            >
                              <div className="rounded-xl border border-os-line bg-os-surface p-5 text-xs text-os-secondary">
                                Switch to <span className="font-semibold text-os-text">Sales</span>,{" "}
                                <span className="font-semibold text-os-text">Membership dues</span>, or{" "}
                                <span className="font-semibold text-os-text">PT dues</span> above to view cards.
                              </div>
                            </ReportsCardsTabs>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
