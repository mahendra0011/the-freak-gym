import type { Metadata } from "next";
import { currentPermissions, requireStaff } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listAuditLogs, listStaff, type AuditRow, type StaffRow } from "@/lib/os/staff";
import { getStaffDashboard, currentMonthIST, listStaffActivity, type StaffDashboard } from "@/lib/os/staff-hr";
import {
  getTodayChecklist,
  listTasks,
  listTodayStaffAttendance,
  staffIdForUser,
  CHECKLIST_ITEMS,
} from "@/lib/os/ops";
import type { StaffAttendanceRow, TaskRow } from "@/lib/os/ops-types";
import StaffBoard from "@/components/os/staff/StaffBoard";
import StaffOps from "@/components/os/staff/StaffOps";
import StaffHR from "@/components/os/staff/StaffHR";

export const metadata: Metadata = { title: "Staff" };

function emptyDashboard(month: string): StaffDashboard {
  return {
    month,
    stats: {
      total: 0,
      active: 0,
      presentToday: 0,
      absentToday: 0,
      onLeaveToday: 0,
      activeTrainers: 0,
      monthlyPayroll: 0,
      pendingSalary: 0,
    },
    alerts: [],
    rows: [],
    leaves: [],
    payslips: [],
    advances: [],
    documents: [],
    certifications: [],
    roster: [],
    shifts: [],
    leaveTypes: [],
    commissions: [],
    birthdays: [],
    weekStart: new Date().toISOString().slice(0, 10),
  };
}

const DEMO_STAFF: StaffRow[] = [
  {
    id: "demo-st-1",
    name: "Anshul Prajapati",
    phone: "9630947917",
    email: "owner@thefreakgym.in",
    gender: "male",
    dob: null,
    preset: "manager",
    accessLevel: "full",
    permissions: ["members.view", "members.create", "billing.collect", "reports.view"],
    revenueVisible: true,
    isActive: true,
    salaryAmount: null,
    storeDiscountLimit: 20,
    hoursThisMonth: 0,
    profile: { shift: "full_day", employmentType: "full_time", weeklyOff: "Sunday" },
  },
  {
    id: "demo-st-2",
    name: "Ramesh Lodhi (Reception)",
    phone: "9876501234",
    email: null,
    gender: "male",
    dob: null,
    preset: "receptionist",
    accessLevel: "no_delete",
    permissions: ["members.view", "members.create", "billing.collect", "attendance.manage", "crm.manage"],
    revenueVisible: false,
    isActive: true,
    salaryAmount: 18000,
    storeDiscountLimit: 5,
    hoursThisMonth: 96.5,
    profile: { shift: "morning", employmentType: "full_time", weeklyOff: "Sunday" },
  },
  {
    id: "demo-st-3",
    name: "Coach Vikram",
    phone: "9123409876",
    email: null,
    gender: "male",
    dob: null,
    preset: "trainer",
    accessLevel: "no_delete",
    permissions: ["members.view", "attendance.manage", "training.assign"],
    revenueVisible: false,
    isActive: true,
    salaryAmount: 22000,
    storeDiscountLimit: 0,
    hoursThisMonth: 112,
    profile: { shift: "evening", employmentType: "full_time", weeklyOff: "Sunday", specialization: "Strength & PT", experienceYears: 4 },
  },
];

const DEMO_AUDIT: AuditRow[] = [
  { id: "demo-au-1", action: "created member", entity: "members", actorName: "Anshul Prajapati", at: "2026-12-13T05:00:00.000Z" },
  { id: "demo-au-2", action: "collected ₹3,000", entity: "FRK/25-26/0007", actorName: "Ramesh Lodhi (Reception)", at: "2026-12-13T06:30:00.000Z" },
];

const DEMO_CHECKLIST: Record<string, boolean> = Object.fromEntries(
  CHECKLIST_ITEMS.map((i) => [i.key, false])
);

export default async function StaffPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireStaff();
  const perms = await currentPermissions(user);
  const isOwner = user.role === "owner";
  const canManage = isOwner || perms.includes("staff.manage");
  const sp = (await searchParams) ?? {};
  const monthParam = typeof sp.month === "string" ? sp.month : "";
  const month = /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : currentMonthIST();

  let staffRows = DEMO_STAFF;
  let audit = DEMO_AUDIT;
  let attendance: StaffAttendanceRow[] = DEMO_STAFF.map((s) => ({
    staffId: s.id,
    name: s.name,
    inAt: s.id === "demo-st-2" ? "2026-12-13T03:30:00.000Z" : null,
    outAt: null,
  }));
  let checklist: Record<string, boolean> = DEMO_CHECKLIST;
  let tasks: TaskRow[] = [
    { id: "demo-task-1", title: "Book treadmill #3 service", assigneeName: "Ramesh Lodhi (Reception)", dueDate: "2026-12-15", status: "open" },
  ];
  let myStaffId: string | null = null;
  let dashboard = emptyDashboard(month);
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    staffRows = [];
    audit = [];
    attendance = [];
    checklist = {};
    tasks = [];
    myStaffId = null;
    try {
      myStaffId = await staffIdForUser(user.gymId, user.id);
      const scopeId = canManage ? undefined : myStaffId ?? undefined;
      const [s, a, att, cl, tk, hr] = await Promise.all([
        listStaff(user.gymId),
        listAuditLogs(user.gymId),
        listTodayStaffAttendance(user.gymId),
        getTodayChecklist(user.gymId),
        listTasks(user.gymId),
        canManage || myStaffId
          ? getStaffDashboard(user.gymId, month, scopeId)
          : Promise.resolve(emptyDashboard(month)),
      ]);
      myStaffId = myStaffId ?? null;
      staffRows = canManage ? s : s.filter((x) => x.id === myStaffId);
      audit = canManage
        ? a
        : myStaffId
          ? await listStaffActivity(user.gymId, { staffId: myStaffId, limit: 20 }).catch(() => [])
          : [];
      attendance = canManage ? att : att.filter((x) => x.staffId === myStaffId);
      checklist = cl;
      tasks = tk;
      dashboard = hr;
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <StaffBoard staffRows={staffRows} audit={audit} demo={demo} canManage={canManage} />
      <StaffOps
        attendance={attendance}
        checklist={checklist}
        tasks={tasks}
        staffOptions={staffRows.map((s) => ({ id: s.id, name: s.name }))}
        myStaffId={myStaffId}
      />
      {!demo && (
        <StaffHR dashboard={dashboard} myStaffId={myStaffId} canManage={canManage} isOwner={isOwner} />
      )}
      {demo && (
        <p className="mt-3 text-[10px] text-white/30">
          Demo ops data · connect DATABASE_URL to see real attendance/checklist/tasks.
        </p>
      )}
    </div>
  );
}
