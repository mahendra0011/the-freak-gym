import type { Metadata } from "next";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { currentPermissions, requireStaff } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { isDbConfigured } from "@/lib/db/client";
import { attendanceSummary } from "@/lib/os/attendance";
import { getBirthdaysToday } from "@/lib/os/attention";
import { listMembers, listPlans } from "@/lib/os/members";
import { daysBetween, todayIST } from "@/lib/os/membership";
import { getOwnerOverview, type OwnerOverviewData } from "@/lib/os/overview";
import { getReports } from "@/lib/os/reports";
import PageHeader from "@/components/os/PageHeader";
import OwnerOverviewTabs, {
  type MembershipCounts,
} from "@/components/os/OwnerOverviewTabs";

export const metadata: Metadata = { title: "Overview" };

export default async function OwnerOverviewPage() {
  const user = await requireStaff();
  const perms = await currentPermissions(user);
  const canRevenue = hasPermission({ role: user.role, perms }, "reports.revenue");
  const today = todayIST();

  let overview: OwnerOverviewData = {
    today,
    monthLabel: "December 2026",
    monthlyCheckins: 0,
    uniqueAttended: 0,
    ptActive: 0,
    ptExpired: 0,
    ptTotal: 0,
    finance: {
      collectedToday: 0,
      collectionMonth: 0,
      admissionMonth: 0,
      membershipDueMonth: 0,
      ptDueMonth: 0,
      servicePaidMonth: 0,
      serviceDueMonth: 0,
      expenseMonth: 0,
      collectionLastMonth: 0,
      admissionLastMonth: 0,
      membershipDueLastMonth: 0,
      ptDueLastMonth: 0,
      servicePaidLastMonth: 0,
      serviceDueLastMonth: 0,
      expenseLastMonth: 0,
      totalAdmission: 0,
      totalCollected: 0,
      totalMembershipDue: 0,
      totalPtDue: 0,
      totalServicePaid: 0,
      totalServiceDue: 0,
      totalExpense: 0,
    },
    calendarDays: [],
  };

  let counts: MembershipCounts = {
    attendanceToday: 0,
    birthdaysToday: 0,
    expiringToday: 0,
    ptExpiringToday: 0,
    exp1_3: 0,
    exp4_7: 0,
    exp8_15: 0,
    expired1_3: 0,
    expired4_7: 0,
    ptExp1_3: 0,
    ptExp4_7: 0,
    ptExp8_15: 0,
    activeMembers: 0,
    expiredMembers: 0,
    totalMembers: 0,
    blockedMembers: 0,
  };

  let members: Awaited<ReturnType<typeof listMembers>> = [];
  let planNames: string[] = [];
  let salesRows: NonNullable<Awaited<ReturnType<typeof getReports>>["salesRows"]> = [];
  let dueCards: NonNullable<Awaited<ReturnType<typeof getReports>>["dueCards"]> = [];

  if (user.gymId && isDbConfigured()) {
    try {
      const [ov, att, mRows, plans, bdays, rep] = await Promise.all([
        getOwnerOverview(user.gymId),
        attendanceSummary(user.gymId),
        listMembers(user.gymId),
        listPlans(user.gymId),
        getBirthdaysToday(user.gymId).catch(() => []),
        getReports(user.gymId, { period: "today" }).catch(() => null),
      ]);

      overview = ov;
      members = mRows;
      planNames = plans.map((p) => p.name);
      salesRows = rep?.salesRows ?? [];
      dueCards = rep?.dueCards ?? [];

      const planLeft = (d: string | null | undefined) =>
        d && d > today ? daysBetween(today, d) - 1 : null;
      const planAgo = (d: string | null | undefined) =>
        d && d < today ? daysBetween(d, today) - 1 : null;

      counts = {
        attendanceToday: att.today,
        birthdaysToday: bdays.length,
        expiringToday: mRows.filter((m) => m.planEnd === today).length,
        ptExpiringToday: mRows.filter((m) => m.ptEnd === today).length,
        exp1_3: mRows.filter((m) => {
          const l = planLeft(m.planEnd);
          return l !== null && l >= 1 && l <= 3;
        }).length,
        exp4_7: mRows.filter((m) => {
          const l = planLeft(m.planEnd);
          return l !== null && l >= 4 && l <= 7;
        }).length,
        exp8_15: mRows.filter((m) => {
          const l = planLeft(m.planEnd);
          return l !== null && l >= 8 && l <= 15;
        }).length,
        expired1_3: mRows.filter((m) => {
          const a = planAgo(m.planEnd);
          return a !== null && a >= 1 && a <= 3;
        }).length,
        expired4_7: mRows.filter((m) => {
          const a = planAgo(m.planEnd);
          return a !== null && a >= 4 && a <= 7;
        }).length,
        ptExp1_3: mRows.filter((m) => {
          const l = planLeft(m.ptEnd);
          return l !== null && l >= 1 && l <= 3;
        }).length,
        ptExp4_7: mRows.filter((m) => {
          const l = planLeft(m.ptEnd);
          return l !== null && l >= 4 && l <= 7;
        }).length,
        ptExp8_15: mRows.filter((m) => {
          const l = planLeft(m.ptEnd);
          return l !== null && l >= 8 && l <= 15;
        }).length,
        activeMembers: mRows.filter(
          (m) => m.status === "active" || m.status === "expiring_soon"
        ).length,
        expiredMembers: mRows.filter((m) => m.status === "expired").length,
        totalMembers: mRows.length,
        blockedMembers: mRows.filter((m) => m.status === "blocked").length,
      };
    } catch (e) {
      console.error("[overview] failed to load", e);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow="Live Control Room"
        title="Overview"
        subtitle="Membership, Finance & Attendance snapshot — click any card or arrow for instant popup details."
        actions={
          <Link
            href="/owner/overview"
            className="os-btn os-btn-secondary os-btn-sm inline-flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Link>
        }
      />

      <OwnerOverviewTabs
        overview={overview}
        counts={counts}
        members={members}
        planNames={planNames}
        salesRows={salesRows}
        dueCards={dueCards}
        canRevenue={canRevenue}
      />
    </div>
  );
}
