import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, Clock, QrCode, UserX, Users } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  attendanceSummary,
  listAbsentMembers,
  listCalendarAttendance,
  listFilteredAttendance,
  listMemberOptions,
  resolveAttendanceWindow,
  type AbsentRow,
  type AttendanceFilter,
  type AttendancePeriod,
  type AttendanceRow,
  type CalendarCheckinRow,
  type MemberOption,
} from "@/lib/os/attendance";
import { listBatches } from "@/lib/os/members";
import { todayIST } from "@/lib/os/membership";
import { getGymSettings } from "@/lib/os/settings";
import { listStaff, type StaffRow } from "@/lib/os/staff";
import AttendanceTabsShell from "@/components/os/attendance/AttendanceTabsShell";
import PageHeader from "@/components/os/PageHeader";
import StatCard from "@/components/os/StatCard";

export const metadata: Metadata = { title: "Attendance" };

const DEMO_TODAY: AttendanceRow[] = [
  {
    id: "demo-att-1",
    memberId: "demo-m-1",
    memberName: "Rahul Verma",
    memberCode: "FRK-0001",
    phone: "9876543210",
    checkIn: "2026-12-13T13:05:00.000Z",
    checkOut: null,
    method: "manual",
  },
  {
    id: "demo-att-2",
    memberId: "demo-m-2",
    memberName: "Priya Singh",
    memberCode: "FRK-0002",
    phone: "9123456780",
    checkIn: "2026-12-13T11:40:00.000Z",
    checkOut: "2026-12-13T12:35:00.000Z",
    method: "manual",
  },
];

const DEMO_ABSENT: AbsentRow[] = [
  {
    id: "demo-m-3",
    name: "Amit Kumar",
    phone: "9988776655",
    memberCode: "FRK-0003",
    lastCheckIn: "2026-11-28",
    daysSince: 15,
  },
  {
    id: "demo-m-4",
    name: "Neha Sahu",
    phone: "9090909090",
    memberCode: "FRK-0004",
    lastCheckIn: "2026-12-02",
    daysSince: 11,
  },
];

const DEMO_OPTIONS: MemberOption[] = [
  { id: "demo-m-1", name: "Rahul Verma", phone: "9876543210", memberCode: "FRK-0001" },
  { id: "demo-m-2", name: "Priya Singh", phone: "9123456780", memberCode: "FRK-0002" },
  { id: "demo-m-5", name: "Sana Khan", phone: "9898989898", memberCode: "FRK-0005" },
];

function firstParam(val: string | string[] | undefined): string | undefined {
  return typeof val === "string" ? val : Array.isArray(val) ? val[0] : undefined;
}

export default async function AttendancePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("attendance.manage");
  const sp = (await searchParams) ?? {};
  const absentDays = Math.max(1, Number(firstParam(sp.absentDays) ?? "7") || 7);
  const filter: AttendanceFilter = {
    period: (firstParam(sp.period) as AttendancePeriod | undefined) ?? "today",
    from: firstParam(sp.from),
    to: firstParam(sp.to),
    method: firstParam(sp.method),
    state: (firstParam(sp.state) as AttendanceFilter["state"] | undefined) ?? "all",
    batchId: firstParam(sp.batchId),
    q: firstParam(sp.q),
    absentDays,
  };
  const win = resolveAttendanceWindow(filter);

  const todayDateKey = todayIST();
  const rawTab = firstParam(sp.tab);
  const initialTab = rawTab === "staff" || rawTab === "calendar" ? rawTab : "checkin";
  const rawMonth = firstParam(sp.month);
  const monthKey = rawMonth && /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : todayDateKey.slice(0, 7);

  let today = DEMO_TODAY;
  let absent = DEMO_ABSENT;
  let memberOptions = DEMO_OPTIONS;
  let batches: { id: string; name: string }[] = [];
  let calendarRows: CalendarCheckinRow[] = [];
  let staffRows: StaffRow[] = [];
  let counts = { today: 41, inside: 12 };
  let demo = true;
  let manualEnabled = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    today = [];
    absent = [];
    memberOptions = [];
    counts = { today: 0, inside: 0 };
    try {
      const [attRows, absRows, opts, sum, batchRows, calRows, stRows] = await Promise.all([
        listFilteredAttendance(user.gymId, filter),
        listAbsentMembers(user.gymId, absentDays),
        listMemberOptions(user.gymId),
        attendanceSummary(user.gymId),
        listBatches(user.gymId).catch(() => []),
        listCalendarAttendance(user.gymId, monthKey).catch(() => []),
        listStaff(user.gymId).catch(() => []),
      ]);
      today = attRows;
      absent = absRows;
      memberOptions = opts;
      counts = sum;
      batches = batchRows.map((b) => ({ id: b.id, name: b.name }));
      calendarRows = calRows;
      staffRows = stRows;
      const attSettings = await getGymSettings(user.gymId).catch(() => null);
      if (attSettings) manualEnabled = attSettings.attendance.manual;
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  const completedDurations = today
    .filter((r) => r.checkOut)
    .map((r) => Math.max(1, Math.round((new Date(r.checkOut!).getTime() - new Date(r.checkIn).getTime()) / 60000)));
  const avgMins = completedDurations.length
    ? Math.round(completedDurations.reduce((a, b) => a + b, 0) / completedDurations.length)
    : 0;

  const stats = [
    { label: "Today's check-ins", value: String(counts.today), icon: CalendarCheck, accent: "text-[#0a8cff]" },
    { label: "Inside now", value: String(counts.inside), icon: Users, accent: "text-[#00e676]" },
    { label: `Absent ${absentDays}+ days`, value: String(absent.length), icon: UserX, accent: "text-amber-400" },
    { label: "Avg session", value: avgMins > 0 ? `${avgMins}m` : "—", icon: Clock, accent: "text-[#7cc4ff]" },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow="Attendance"
        title="Attendance"
        subtitle="Check-in / check-out, date & method filters, live crowd count, and absent follow-up."
        actions={
          <Link href="/owner/attendance/gate" className="os-btn os-btn-secondary os-btn-sm">
            <QrCode className="h-3.5 w-3.5" /> Check-in QR
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, accent }) => (
          <StatCard key={label} label={label} value={value} icon={Icon} accent={accent} />
        ))}
      </div>

      <AttendanceTabsShell
        initialTab={initialTab}
        monthKey={monthKey}
        todayDateKey={todayDateKey}
        calendarRows={calendarRows}
        staffRows={staffRows}
        today={today}
        absent={absent}
        memberOptions={memberOptions}
        batches={batches}
        filter={filter}
        periodLabel={win.label}
        insideCount={counts.inside}
        absentDays={absentDays}
        demo={demo}
        manualEnabled={manualEnabled}
      />
    </div>
  );
}
