import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getReports, type DueWindow, type ReportPeriod, type ReportsData, type ReportsFilter } from "@/lib/os/reports";
import ReportsView from "@/components/os/reports/ReportsView";

export const metadata: Metadata = { title: "Reports" };

const DEMO: ReportsData = {
  periodLabel: "This month",
  fromDate: "2026-12-01",
  toDate: "2026-12-15",
  collectionToday: 24500,
  collectionMonth: 182000,
  expensesMonth: 96500,
  profitMonth: 85500,
  activeMembers: 186,
  newJoinsMonth: 23,
  duesPending: 38200,
  leadTotal: 64,
  leadJoined: 41,
  leadConversion: 64,
  byMode: [
    { label: "upi", amount: 98400 },
    { label: "cash", amount: 52300 },
    { label: "card", amount: 31300 },
  ],
  trend: [
    { label: "2026-07", amount: 121000 },
    { label: "2026-08", amount: 138500 },
    { label: "2026-09", amount: 129000 },
    { label: "2026-10", amount: 156000 },
    { label: "2026-11", amount: 171000 },
    { label: "2026-12", amount: 182000 },
  ],
  trend12: [
    { label: "2026-07", amount: 121000, registrations: 14, expired: 8 },
    { label: "2026-08", amount: 138500, registrations: 18, expired: 10 },
    { label: "2026-09", amount: 129000, registrations: 15, expired: 9 },
    { label: "2026-10", amount: 156000, registrations: 22, expired: 11 },
    { label: "2026-11", amount: 171000, registrations: 25, expired: 13 },
    { label: "2026-12", amount: 182000, registrations: 23, expired: 12 },
  ],
  planDue: [
    { name: "Neha Sahu", phone: null, till: "2026-12-16", plan: "Quarterly Strength" },
    { name: "Rohit Yadav", phone: null, till: "2026-12-18", plan: "Monthly Gym" },
    { name: "Sana Khan", phone: null, till: "2026-12-19", plan: "Yearly Beast" },
  ],
  ptDue: [
    { name: "Kritika Jain", expiry: "2027-01-05", balance: 2 },
    { name: "Sagar Tiwari", expiry: "2027-02-01", balance: 8 },
  ],
  sourceBreakdown: [
    { source: "walk-in", joins: 88 },
    { source: "Instagram", joins: 52 },
    { source: "referral", joins: 31 },
    { source: "Google", joins: 15 },
  ],
  heatmap: [
    { day: "Mon", hour: 7, count: 28 },
    { day: "Mon", hour: 8, count: 34 },
    { day: "Mon", hour: 10, count: 16 },
    { day: "Mon", hour: 12, count: 12 },
    { day: "Mon", hour: 17, count: 30 },
    { day: "Mon", hour: 18, count: 42 },
    { day: "Mon", hour: 19, count: 38 },
    { day: "Mon", hour: 20, count: 24 },
    { day: "Tue", hour: 7, count: 25 },
    { day: "Tue", hour: 8, count: 30 },
    { day: "Tue", hour: 10, count: 14 },
    { day: "Tue", hour: 17, count: 26 },
    { day: "Tue", hour: 18, count: 35 },
    { day: "Tue", hour: 19, count: 31 },
    { day: "Tue", hour: 20, count: 20 },
    { day: "Wed", hour: 7, count: 24 },
    { day: "Wed", hour: 8, count: 29 },
    { day: "Wed", hour: 9, count: 18 },
    { day: "Wed", hour: 10, count: 15 },
    { day: "Wed", hour: 17, count: 28 },
    { day: "Wed", hour: 18, count: 33 },
    { day: "Wed", hour: 19, count: 44 },
    { day: "Wed", hour: 20, count: 26 },
    { day: "Thu", hour: 7, count: 22 },
    { day: "Thu", hour: 8, count: 27 },
    { day: "Thu", hour: 10, count: 13 },
    { day: "Thu", hour: 17, count: 24 },
    { day: "Thu", hour: 18, count: 30 },
    { day: "Thu", hour: 19, count: 29 },
    { day: "Thu", hour: 20, count: 18 },
    { day: "Fri", hour: 7, count: 26 },
    { day: "Fri", hour: 8, count: 32 },
    { day: "Fri", hour: 10, count: 16 },
    { day: "Fri", hour: 17, count: 34 },
    { day: "Fri", hour: 18, count: 47 },
    { day: "Fri", hour: 19, count: 41 },
    { day: "Fri", hour: 20, count: 27 },
    { day: "Sat", hour: 8, count: 24 },
    { day: "Sat", hour: 9, count: 26 },
    { day: "Sat", hour: 10, count: 30 },
    { day: "Sat", hour: 11, count: 22 },
    { day: "Sat", hour: 17, count: 35 },
    { day: "Sat", hour: 18, count: 40 },
    { day: "Sat", hour: 19, count: 33 },
    { day: "Sun", hour: 8, count: 14 },
    { day: "Sun", hour: 9, count: 18 },
    { day: "Sun", hour: 10, count: 20 },
    { day: "Sun", hour: 11, count: 12 },
  ],
  retention: 72,
  expenseByCategory: [
    { category: "salary", amount: 52000, count: 4 },
    { category: "rent", amount: 30000, count: 1 },
    { category: "utilities", amount: 14500, count: 2 },
  ],
  planBreakdown: [
    { id: "p1", name: "Quarterly Strength", members: 68, revenue: 96000 },
    { id: "p2", name: "Monthly Gym", members: 84, revenue: 54000 },
    { id: "p3", name: "Yearly Beast", members: 34, revenue: 32000 },
  ],
  duesList: [
    { id: "d1", invoiceId: "i1", invoiceNo: "INV-FRK-0010", memberName: "Arjun Yadav", phone: null, amount: 3500, dueDate: "2026-12-05", daysOverdue: 10 },
  ],
  memberStatusBreakdown: [
    { status: "active", count: 186 },
    { status: "expiring_soon", count: 12 },
    { status: "expired", count: 19 },
  ],
  inactiveMembers: [],
  plans: [],
  branches: [],
};

function firstParam(val: string | string[] | undefined): string | undefined {
  return typeof val === "string" ? val : Array.isArray(val) ? val[0] : undefined;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("reports.revenue");
  const sp = (await searchParams) ?? {};
  const filter: ReportsFilter = {
    period: (firstParam(sp.period) as ReportPeriod | undefined) ?? "month",
    from: firstParam(sp.from),
    to: firstParam(sp.to),
    mode: firstParam(sp.mode),
    dueWindow: (firstParam(sp.dueWindow) as DueWindow | undefined) ?? "14d",
    planId: firstParam(sp.planId),
    branchId: firstParam(sp.branchId),
  };

  let data = DEMO;
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    try {
      data = await getReports(user.gymId, filter);
      demo = false;
    } catch (e) {
      // Never mask a DB failure with fake numbers — show honest zeros.
      console.error("[reports] getReports failed", e);
      data = {
        ...DEMO,
        collectionToday: 0,
        collectionMonth: 0,
        expensesMonth: 0,
        profitMonth: 0,
        activeMembers: 0,
        newJoinsMonth: 0,
        duesPending: 0,
        leadTotal: 0,
        leadJoined: 0,
        leadConversion: 0,
        byMode: [],
        trend: [],
        planDue: [],
        ptDue: [],
        sourceBreakdown: [],
        heatmap: [],
        retention: null,
        expenseByCategory: [],
        planBreakdown: [],
        duesList: [],
        memberStatusBreakdown: [],
        inactiveMembers: [],
      };
      demo = false;
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <ReportsView data={data} filter={filter} demo={demo} />
    </div>
  );
}
