import type { Metadata } from "next";
import { CalendarCheck, UserX, Users } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  attendanceSummary,
  listAbsentMembers,
  listMemberOptions,
  listTodayAttendance,
  type AbsentRow,
  type AttendanceRow,
  type MemberOption,
} from "@/lib/os/attendance";
import { getGymSettings } from "@/lib/os/settings";
import AttendanceBoard from "@/components/os/attendance/AttendanceBoard";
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

export default async function AttendancePage() {
  const user = await requirePermission("attendance.manage");

  let today = DEMO_TODAY;
  let absent = DEMO_ABSENT;
  let memberOptions = DEMO_OPTIONS;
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
      [today, absent, memberOptions, counts] = await Promise.all([
        listTodayAttendance(user.gymId),
        listAbsentMembers(user.gymId),
        listMemberOptions(user.gymId),
        attendanceSummary(user.gymId),
      ]);
      const attSettings = await getGymSettings(user.gymId).catch(() => null);
      if (attSettings) manualEnabled = attSettings.attendance.manual;
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  const stats = [
    { label: "Today's check-ins", value: counts.today, icon: CalendarCheck, accent: "text-[#0a8cff]" },
    { label: "Inside now", value: counts.inside, icon: Users, accent: "text-[#00e676]" },
    { label: "Absent 7+ days", value: absent.length, icon: UserX, accent: "text-amber-400" },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow="Floor"
        title="Attendance"
        subtitle="Check-in / check-out, live crowd count and absent follow-up."
      />

      <div className="grid grid-cols-3 gap-3">
        {stats.map(({ label, value, icon: Icon, accent }) => (
          <StatCard key={label} label={label} value={String(value)} icon={Icon} accent={accent} />
        ))}
      </div>

      <AttendanceBoard
        today={today}
        absent={absent}
        memberOptions={memberOptions}
        demo={demo}
        manualEnabled={manualEnabled}
      />
    </div>
  );
}
