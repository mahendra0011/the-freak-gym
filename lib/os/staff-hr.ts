/**
 * Staff HR DAL: dashboard, profile, attendance, leaves, payroll, payouts,
 * advances, increments, documents, certifications, roster, commissions,
 * warnings, ratings and notes.
 *
 * Every query runs inside `withTenant` so RLS scopes rows to the gym.
 */
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  auditLogs,
  batches,
  commissionEntries,
  gymClasses,
  gyms,
  leaveBalances,
  leaveRequests,
  leaveTypes,
  members,
  payslips,
  ptPacks,
  ptSessions,
  salaryPayments,
  salaryRuns,
  saleItems,
  sales,
  shiftRoster,
  shifts,
  staff,
  staffAdvances,
  staffAttendance,
  staffCertifications,
  staffDocuments,
  staffIncrements,
  staffNotes,
  staffPayrollSettings,
  staffRatings,
  staffTrainerProfiles,
  staffWarnings,
  users,
} from "@/lib/db/schema";
import { addDays, todayIST } from "./membership";
import { computePayslip, leaveDaysBetween, round2, toNum, workingDaysInMonth } from "./staff-payroll";
import { decryptField, encryptField, maskSecret } from "./field-crypto";
import type { AccessLevel, Permission, StaffPreset } from "@/lib/auth/permissions";

export class StaffHrError extends Error {}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function currentMonthIST(): string {
  return todayIST().slice(0, 7);
}

export function isValidMonth(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

function monthStart(month: string): string {
  return `${month}-01`;
}

function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

/** [start, nextMonthStart) as IST-anchored Date objects for timestamptz filters. */
function istMonthBounds(month: string): { start: Date; end: Date } {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return {
    start: new Date(`${month}-01T00:00:00+05:30`),
    end: new Date(`${next}-01T00:00:00+05:30`),
  };
}

export function weeklyOffNumbers(offDays: string[] | null | undefined): number[] {
  if (!offDays?.length) return [0];
  const out = offDays
    .map((d) => WEEKDAYS.findIndex((w) => w.toLowerCase() === d.trim().toLowerCase()))
    .filter((n) => n >= 0);
  return out.length ? Array.from(new Set(out)) : [0];
}

function overlapDaysWithinMonth(from: string, to: string, month: string): number {
  const start = monthStart(month);
  const end = monthEnd(month);
  const a = from > start ? from : start;
  const b = to < end ? to : end;
  return a <= b ? leaveDaysBetween(a, b) : 0;
}

function daysUntil(dateISO: string | null, today = todayIST()): number | null {
  if (!dateISO) return null;
  const target = Date.parse(`${dateISO}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(target)) return null;
  return Math.round((target - now) / 86_400_000);
}

/** Next birthday / work anniversary within `window` days (year wrap safe). */
export function upcomingAnniversary(
  dateISO: string | null,
  today = todayIST(),
  window = 7
): { date: string; daysAway: number } | null {
  if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return null;
  const md = dateISO.slice(5);
  let candidate = `${today.slice(0, 4)}-${md}`;
  if (candidate < today) candidate = `${Number(today.slice(0, 4)) + 1}-${md}`;
  const daysAway = daysUntil(candidate, today);
  if (daysAway == null || daysAway < 0 || daysAway > window) return null;
  return { date: candidate, daysAway };
}

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type StaffAlert = {
  id: string;
  kind: string;
  severity: "red" | "yellow" | "green";
  staffId?: string;
  staffName?: string;
  message: string;
  date?: string;
};

export type StaffDetailRow = {
  id: string;
  userId: string;
  name: string;
  phone: string | null;
  email: string | null;
  photoUrl: string | null;
  gender: string | null;
  dob: string | null;
  preset: string;
  accessLevel: string;
  permissions: string[];
  isActive: boolean;
  employeeId: string | null;
  joiningDate: string | null;
  employmentType: string;
  probationEnd: string | null;
  weeklyOff: string[];
  shift: string;
  todayStatus: "present" | "late" | "absent" | "leave" | "weekly_off";
  bloodGroup: string | null;
  address: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  emergencyRelation: string | null;
  monthlySalary: number;
  salaryType: string;
  bankOrUpiSet: boolean;
  storeDiscountLimit: number;
  specializations: string[];
  capacity: number;
  presentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  hoursThisMonth: number;
  lateCount: number;
  overtimeHours: number;
  ptMembers: number;
  ptSessionsDone: number;
  storeCommission: number;
  pendingSalary: number;
  openAdvance: number;
  documentCount: number;
  certificationCount: number;
};

export type LeaveRow = {
  id: string;
  staffId: string;
  staffName: string;
  typeName: string;
  paid: boolean;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string | null;
  status: string;
  replacementStaffId: string | null;
  createdAt: string;
};

export type PayslipRow = {
  id: string;
  staffId: string;
  staffName: string;
  month: string;
  baseSalary: number;
  presentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  overtimePay: number;
  ptEarnings: number;
  commissionAmount: number;
  bonus: number;
  absentDeduction: number;
  lateDeduction: number;
  advanceRecovery: number;
  otherDeduction: number;
  gross: number;
  deductions: number;
  net: number;
  status: string;
  paidAmount: number;
};

export type AdvanceRow = {
  id: string;
  staffId: string;
  staffName: string;
  amount: number;
  givenOn: string;
  monthlyRecovery: number;
  recovered: number;
  balance: number;
  status: string;
  notes: string | null;
};

export type PaymentRow = {
  id: string;
  staffId: string;
  staffName: string;
  payslipId: string | null;
  amount: number;
  mode: string;
  reference: string | null;
  paidOn: string;
};

export type DocumentRow = {
  id: string;
  staffId: string;
  staffName: string;
  docType: string;
  numberMasked: string | null;
  fileName: string | null;
  fileUrl: string | null;
  expiryDate: string | null;
  uploadedAt: string;
};

export type CertificationRow = {
  id: string;
  staffId: string;
  staffName: string;
  name: string;
  issuer: string | null;
  number: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  fileUrl: string | null;
};

export type RosterRow = {
  id: string;
  staffId: string;
  staffName: string;
  workDate: string;
  shiftId: string | null;
  shiftName: string | null;
  startTime: string | null;
  endTime: string | null;
  note: string | null;
};

export type ShiftRow = { id: string; name: string; startTime: string; endTime: string; graceMinutes: number };

export type LeaveTypeRow = { id: string; name: string; paid: boolean; yearlyQuota: number };

export type CommissionSummaryRow = {
  staffId: string;
  staffName: string;
  storeCommission: number;
  ptSessions: number;
  ptEarnings: number;
  manualCommission: number;
  total: number;
  /** Average member rating (1-5) and how many ratings. */
  ratingAvg: number;
  ratingCount: number;
  /** % of this month's PT sessions that were missed / cancelled. */
  noShowPct: number;
};

export type BirthdayRow = {
  staffId: string;
  name: string;
  date: string;
  daysAway: number;
  type: "birthday" | "anniversary";
};

export type StaffDashboard = {
  month: string;
  stats: {
    total: number;
    active: number;
    presentToday: number;
    absentToday: number;
    onLeaveToday: number;
    activeTrainers: number;
    monthlyPayroll: number;
    pendingSalary: number;
  };
  alerts: StaffAlert[];
  rows: StaffDetailRow[];
  leaves: LeaveRow[];
  payslips: PayslipRow[];
  advances: AdvanceRow[];
  documents: DocumentRow[];
  certifications: CertificationRow[];
  roster: RosterRow[];
  shifts: ShiftRow[];
  leaveTypes: LeaveTypeRow[];
  commissions: CommissionSummaryRow[];
  birthdays: BirthdayRow[];
  weekStart: string;
};

export type AttendanceDayRow = {
  id: string;
  staffId: string;
  staffName: string;
  workDate: string | null;
  inAt: string | null;
  outAt: string | null;
  hours: number;
  status: string;
  method: string;
  lateMinutes: number;
  overtimeMinutes: number;
  editReason: string | null;
};

export type LeaveBalanceRow = {
  id: string;
  typeId: string;
  typeName: string;
  paid: boolean;
  year: number;
  quota: number;
  used: number;
};

export type IncrementRow = {
  id: string;
  oldSalary: number;
  newSalary: number;
  effectiveDate: string;
  reason: string | null;
  createdAt: string;
};

export type WarningRow = {
  id: string;
  note: string;
  severity: string;
  createdAt: string;
};

export type NoteRow = { id: string; note: string; createdAt: string };

export type RatingRow = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
};

export type ActivityRow = {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  actorName: string | null;
  at: string;
};

export type StaffProfileDetail = {
  row: StaffDetailRow;
  payroll: {
    salaryType: string;
    monthlySalary: number;
    perSessionRate: number;
    commissionPercent: number;
    productCommissionPercent: number;
    overtimeRate: number;
    lateDeductionPerHour: number;
    paymentMode: string;
    bankAccountMasked: string | null;
    ifsc: string | null;
    upiId: string | null;
    canViewRevenue: boolean;
  };
  trainer: {
    specializations: string[];
    experienceYears: number;
    capacity: number;
    bio: string | null;
    showOnApp: boolean;
  };
  attendance: AttendanceDayRow[];
  leaveRequests: LeaveRow[];
  leaveBalances: LeaveBalanceRow[];
  payslips: PayslipRow[];
  payments: PaymentRow[];
  advances: AdvanceRow[];
  increments: IncrementRow[];
  documents: DocumentRow[];
  certifications: CertificationRow[];
  warnings: WarningRow[];
  notes: NoteRow[];
  ratings: RatingRow[];
  activity: ActivityRow[];
  commission: CommissionSummaryRow;
  ptMembers: { memberName: string; sessionsLeft: number; expiry: string | null }[];
};

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

type StaffBase = {
  id: string;
  userId: string;
  name: string;
  phone: string | null;
  email: string | null;
  photoUrl: string | null;
  gender: string | null;
  dob: string | null;
  isActive: boolean;
  preset: string;
  accessLevel: string;
  permissionsJson: unknown;
  salaryJson: unknown;
  employeeId: string | null;
  joiningDate: string | null;
  employmentType: string;
  probationEnd: string | null;
  weeklyOff: string[] | null;
  storeDiscountLimit: string;
};

function profileOf(salaryJson: unknown): Record<string, unknown> {
  if (!salaryJson || typeof salaryJson !== "object") return {};
  const p = (salaryJson as Record<string, unknown>).profile;
  return p && typeof p === "object" ? (p as Record<string, unknown>) : {};
}

function legacySalary(salaryJson: unknown): number {
  if (!salaryJson || typeof salaryJson !== "object") return 0;
  return toNum((salaryJson as Record<string, unknown>).amount);
}

export async function getStaffDashboard(
  gymId: string,
  month: string = currentMonthIST(),
  /** When set, only this staff member's data is returned (staff self-service). */
  scopeStaffId?: string
): Promise<StaffDashboard> {
  if (!isValidMonth(month)) month = currentMonthIST();
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    const start = monthStart(month);
    const end = monthEnd(month);
    const bounds = istMonthBounds(month);

    const baseAll: StaffBase[] = await tx
      .select({
        id: staff.id,
        userId: staff.userId,
        name: users.name,
        phone: users.phone,
        email: users.email,
        photoUrl: users.photoUrl,
        gender: users.gender,
        dob: users.dob,
        isActive: users.isActive,
        preset: staff.presetRole,
        accessLevel: staff.accessLevel,
        permissionsJson: staff.permissionsJson,
        salaryJson: staff.salaryJson,
        employeeId: staff.employeeId,
        joiningDate: staff.joiningDate,
        employmentType: staff.employmentType,
        probationEnd: staff.probationEnd,
        weeklyOff: staff.weeklyOff,
        storeDiscountLimit: staff.storeDiscountLimit,
      })
      .from(staff)
      .innerJoin(users, eq(users.id, staff.userId))
      .where(and(eq(staff.gymId, gymId), isNull(staff.deletedAt)))
      .orderBy(asc(users.name));

    // Staff self-service: everything below is computed for this one person.
    const base = scopeStaffId ? baseAll.filter((b) => b.id === scopeStaffId) : baseAll;
    const inScope = (id: string | null | undefined) => !scopeStaffId || id === scopeStaffId;

    const payrollRows = await tx
      .select()
      .from(staffPayrollSettings)
      .where(eq(staffPayrollSettings.gymId, gymId));
    const trainerRows = await tx
      .select()
      .from(staffTrainerProfiles)
      .where(eq(staffTrainerProfiles.gymId, gymId));
    const attRows = await tx
      .select({
        id: staffAttendance.id,
        staffId: staffAttendance.staffId,
        workDate: staffAttendance.workDate,
        inAt: staffAttendance.inAt,
        outAt: staffAttendance.outAt,
        status: staffAttendance.status,
        lateMinutes: staffAttendance.lateMinutes,
        overtimeMinutes: staffAttendance.overtimeMinutes,
      })
      .from(staffAttendance)
      .where(
        and(
          eq(staffAttendance.gymId, gymId),
          gte(staffAttendance.workDate, start),
          lte(staffAttendance.workDate, end)
        )
      );
    const leaveRowsRaw = await tx
      .select({
        id: leaveRequests.id,
        staffId: leaveRequests.staffId,
        typeName: leaveTypes.name,
        paid: leaveTypes.paid,
        fromDate: leaveRequests.fromDate,
        toDate: leaveRequests.toDate,
        days: leaveRequests.days,
        reason: leaveRequests.reason,
        status: leaveRequests.status,
        replacementStaffId: leaveRequests.replacementStaffId,
        createdAt: leaveRequests.createdAt,
      })
      .from(leaveRequests)
      .innerJoin(leaveTypes, eq(leaveTypes.id, leaveRequests.typeId))
      .where(eq(leaveRequests.gymId, gymId))
      .orderBy(desc(leaveRequests.createdAt))
      .limit(150);
    const payslipRows = await tx
      .select()
      .from(payslips)
      .where(eq(payslips.gymId, gymId))
      .orderBy(desc(payslips.month))
      .limit(300);
    const advanceRows = await tx
      .select()
      .from(staffAdvances)
      .where(and(eq(staffAdvances.gymId, gymId), eq(staffAdvances.status, "open")))
      .orderBy(desc(staffAdvances.givenOn));
    const docRows = await tx
      .select()
      .from(staffDocuments)
      .where(and(eq(staffDocuments.gymId, gymId), isNull(staffDocuments.deletedAt)))
      .orderBy(desc(staffDocuments.uploadedAt));
    const certRows = await tx
      .select()
      .from(staffCertifications)
      .where(and(eq(staffCertifications.gymId, gymId), isNull(staffCertifications.deletedAt)))
      .orderBy(desc(staffCertifications.createdAt));
    const shiftRows = await tx
      .select()
      .from(shifts)
      .where(and(eq(shifts.gymId, gymId), eq(shifts.isActive, true)))
      .orderBy(asc(shifts.startTime));
    const leaveTypeRows = await tx
      .select()
      .from(leaveTypes)
      .where(eq(leaveTypes.gymId, gymId))
      .orderBy(asc(leaveTypes.name));

    // Roster for the current week (Mon..Sun)
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const weekStart = addDays(today, mondayOffset);
    const weekEnd = addDays(weekStart, 6);
    const rosterRows = await tx
      .select({
        id: shiftRoster.id,
        staffId: shiftRoster.staffId,
        workDate: shiftRoster.workDate,
        shiftId: shiftRoster.shiftId,
        shiftName: shifts.name,
        startTime: shifts.startTime,
        endTime: shifts.endTime,
        note: shiftRoster.note,
      })
      .from(shiftRoster)
      .leftJoin(shifts, eq(shifts.id, shiftRoster.shiftId))
      .where(
        and(
          eq(shiftRoster.gymId, gymId),
          gte(shiftRoster.workDate, weekStart),
          lte(shiftRoster.workDate, weekEnd)
        )
      );

    const storeCommRows = await tx
      .select({
        userId: sales.createdBy,
        amount: sql<number>`coalesce(sum(${saleItems.commissionAmount} * greatest(0, 1 - (${saleItems.returnedQty} / nullif(${saleItems.qty}, 0)))), 0)::float8`,
      })
      .from(saleItems)
      .innerJoin(sales, eq(sales.id, saleItems.saleId))
      .where(
        and(
          eq(sales.gymId, gymId),
          gte(sales.createdAt, bounds.start),
          lte(sales.createdAt, bounds.end),
          sql`${sales.status}::text <> 'cancelled'`
        )
      )
      .groupBy(sales.createdBy);

    const ptDoneRows = await tx
      .select({
        trainerId: ptPacks.trainerId,
        sessions: sql<number>`count(*)::int`,
      })
      .from(ptSessions)
      .innerJoin(ptPacks, eq(ptPacks.id, ptSessions.ptPackId))
      .innerJoin(members, eq(members.id, ptPacks.memberId))
      .where(
        and(
          eq(members.gymId, gymId),
          eq(ptSessions.status, "done"),
          gte(ptSessions.startAt, bounds.start),
          lte(ptSessions.startAt, bounds.end)
        )
      )
      .groupBy(ptPacks.trainerId);

    const ratingRows = await tx
      .select({
        staffId: staffRatings.staffId,
        avg: sql<string>`avg(${staffRatings.rating})`,
        c: sql<string>`count(*)`,
      })
      .from(staffRatings)
      .where(eq(staffRatings.gymId, gymId))
      .groupBy(staffRatings.staffId);
    const ratingByStaff = new Map(ratingRows.map((x) => [x.staffId, { avg: round2(toNum(x.avg)), count: Number(x.c) }]));

    const ptStatusRows = await tx
      .select({
        trainerId: ptPacks.trainerId,
        total: sql<string>`count(*)`,
        missed: sql<string>`count(*) filter (where ${ptSessions.status} in ('missed', 'cancelled', 'no_show'))`,
      })
      .from(ptSessions)
      .innerJoin(ptPacks, eq(ptPacks.id, ptSessions.ptPackId))
      .innerJoin(members, eq(members.id, ptPacks.memberId))
      .where(and(eq(members.gymId, gymId), gte(ptSessions.startAt, bounds.start), lte(ptSessions.startAt, bounds.end)))
      .groupBy(ptPacks.trainerId);
    const ptStatusByTrainer = new Map(ptStatusRows.map((x) => [x.trainerId, { total: Number(x.total), missed: Number(x.missed) }]));

    const ptMemberRows = await tx
      .select({
        trainerId: ptPacks.trainerId,
        members: sql<number>`count(*)::int`,
      })
      .from(ptPacks)
      .innerJoin(members, eq(members.id, ptPacks.memberId))
      .where(
        and(
          eq(members.gymId, gymId),
          sql`${ptPacks.sessionsUsed} < ${ptPacks.sessionsTotal}`
        )
      )
      .groupBy(ptPacks.trainerId);

    const manualCommRows = await tx
      .select({
        staffId: commissionEntries.staffId,
        amount: sql<number>`coalesce(sum(${commissionEntries.amount}), 0)::float8`,
      })
      .from(commissionEntries)
      .where(
        and(
          eq(commissionEntries.gymId, gymId),
          eq(commissionEntries.month, month),
          sql`${commissionEntries.status} <> 'reversed'`
        )
      )
      .groupBy(commissionEntries.staffId);

    const nameById = new Map(base.map((b) => [b.id, b.name]));
    const idByUserId = new Map(base.map((b) => [b.userId, b.id]));
    const payrollById = new Map(payrollRows.map((p) => [p.staffId, p]));
    const trainerById = new Map(trainerRows.map((p) => [p.staffId, p]));
    const storeCommByStaff = new Map(
      storeCommRows.map((r) => [r.userId ? idByUserId.get(r.userId) ?? "" : "", toNum(r.amount)])
    );
    const ptDoneByStaff = new Map(ptDoneRows.map((r) => [r.trainerId ?? "", toNum(r.sessions)]));
    const ptMembersByStaff = new Map(ptMemberRows.map((r) => [r.trainerId ?? "", toNum(r.members)]));
    const manualCommByStaff = new Map(manualCommRows.map((r) => [r.staffId, toNum(r.amount)]));

    const approvedLeaves = leaveRowsRaw.filter((l) => l.status === "approved");
    const onLeaveToday = new Set(
      approvedLeaves
        .filter((l) => l.fromDate <= today && l.toDate >= today)
        .map((l) => l.staffId)
    );

    const todayAtt = attRows.filter((a) => a.workDate === today);
    const todayAttByStaff = new Map(todayAtt.map((a) => [a.staffId, a]));

    const pendingSalaryByStaff = new Map<string, number>();
    let pendingSalaryTotal = 0;
    for (const p of payslipRows) {
      if (!inScope(p.staffId)) continue;
      if (p.status === "paid") continue;
      const due = Math.max(0, toNum(p.net) - toNum(p.paidAmount));
      if (due <= 0) continue;
      pendingSalaryTotal += due;
      pendingSalaryByStaff.set(p.staffId, round2((pendingSalaryByStaff.get(p.staffId) ?? 0) + due));
    }

    const openAdvanceByStaff = new Map<string, number>();
    for (const a of advanceRows) {
      openAdvanceByStaff.set(a.staffId, round2((openAdvanceByStaff.get(a.staffId) ?? 0) + toNum(a.balance)));
    }

    let monthlyPayroll = 0;
    const rows: StaffDetailRow[] = base.map((b) => {
      const pay = payrollById.get(b.id);
      const trainer = trainerById.get(b.id);
      const profile = profileOf(b.salaryJson);
      const monthlySalary = pay ? toNum(pay.monthlySalary) : legacySalary(b.salaryJson);
      if (b.isActive) monthlyPayroll += monthlySalary;

      const mine = attRows.filter((a) => a.staffId === b.id);
      const byDate = new Map<string, typeof mine>();
      for (const a of mine) {
        if (!a.workDate) continue;
        const list = byDate.get(a.workDate) ?? [];
        list.push(a);
        byDate.set(a.workDate, list);
      }
      let presentDays = 0;
      let hours = 0;
      let lateCount = 0;
      let overtimeMinutes = 0;
      for (const dayRows of byDate.values()) {
        const first = dayRows[0];
        if (first.status === "half_day") presentDays += 0.5;
        else if (first.inAt) presentDays += 1;
        for (const r of dayRows) {
          if (r.inAt && r.outAt) hours += (r.outAt.getTime() - r.inAt.getTime()) / 3_600_000;
          if (r.lateMinutes > 0) lateCount += 1;
          overtimeMinutes += r.overtimeMinutes;
        }
      }

      const offNums = weeklyOffNumbers(b.weeklyOff);
      const isWeekOff = offNums.includes(new Date(`${today}T00:00:00Z`).getUTCDay());
      const att = todayAttByStaff.get(b.id);
      let todayStatus: StaffDetailRow["todayStatus"];
      if (onLeaveToday.has(b.id)) todayStatus = "leave";
      else if (att?.inAt) todayStatus = att.lateMinutes > 0 ? "late" : "present";
      else if (isWeekOff) todayStatus = "weekly_off";
      else todayStatus = "absent";

      const docs = docRows.filter((d) => d.staffId === b.id);
      const certs = certRows.filter((c) => c.staffId === b.id);
      const storeCommission = storeCommByStaff.get(b.id) ?? 0;
      const ptSessionsDone = ptDoneByStaff.get(b.id) ?? 0;
      const ptEarnings = round2(ptSessionsDone * toNum(pay?.perSessionRate));
      const manualCommission = manualCommByStaff.get(b.id) ?? 0;

      return {
        id: b.id,
        userId: b.userId,
        name: b.name,
        phone: b.phone,
        email: b.email,
        photoUrl: b.photoUrl,
        gender: b.gender,
        dob: b.dob,
        preset: b.preset,
        accessLevel: b.accessLevel,
        permissions: Array.isArray(b.permissionsJson) ? (b.permissionsJson as string[]) : [],
        isActive: b.isActive,
        employeeId: b.employeeId,
        joiningDate: b.joiningDate,
        employmentType: b.employmentType,
        probationEnd: b.probationEnd,
        weeklyOff: b.weeklyOff ?? [],
        shift: typeof profile.shift === "string" ? profile.shift : "full_day",
        todayStatus,
        bloodGroup: typeof profile.bloodGroup === "string" ? profile.bloodGroup : null,
        address: typeof profile.address === "string" ? profile.address : null,
        emergencyName: typeof profile.emergencyName === "string" ? profile.emergencyName : null,
        emergencyPhone: typeof profile.emergencyPhone === "string" ? profile.emergencyPhone : null,
        emergencyRelation: typeof profile.emergencyRelation === "string" ? profile.emergencyRelation : null,
        monthlySalary,
        salaryType: pay?.salaryType ?? (typeof profile.salaryType === "string" ? profile.salaryType : "fixed"),
        bankOrUpiSet: Boolean(pay?.bankAccountEnc || pay?.upiId || profile.bankOrUpi),
        storeDiscountLimit: toNum(b.storeDiscountLimit),
        specializations: trainer?.specializations ?? [],
        capacity: trainer?.capacity ?? 0,
        presentDays,
        paidLeaveDays: round2(
          approvedLeaves
            .filter((l) => l.staffId === b.id && l.paid)
            .reduce((sum, l) => sum + overlapDaysWithinMonth(l.fromDate, l.toDate, month), 0)
        ),
        unpaidLeaveDays: round2(
          approvedLeaves
            .filter((l) => l.staffId === b.id && !l.paid)
            .reduce((sum, l) => sum + overlapDaysWithinMonth(l.fromDate, l.toDate, month), 0)
        ),
        absentDays: 0,
        hoursThisMonth: Math.round(hours * 10) / 10,
        lateCount,
        overtimeHours: Math.round((overtimeMinutes / 60) * 10) / 10,
        ptMembers: ptMembersByStaff.get(b.id) ?? 0,
        ptSessionsDone,
        storeCommission: round2(storeCommission + ptEarnings + manualCommission),
        pendingSalary: pendingSalaryByStaff.get(b.id) ?? 0,
        openAdvance: openAdvanceByStaff.get(b.id) ?? 0,
        documentCount: docs.length,
        certificationCount: certs.length,
      };
    });

    // Absent days per row from working days vs logged/approved days.
    const currentMonth = currentMonthIST();
    for (const r of rows) {
      const offs = weeklyOffNumbers(r.weeklyOff);
      const elapsed =
        month === currentMonth
          ? Math.max(
              1,
              Math.min(
                Number(today.slice(8, 10)),
                Number(monthEnd(month).slice(8, 10))
              )
            )
          : Number(monthEnd(month).slice(8, 10));
      // Eligible days = working days until today (or full month) minus weekly offs.
      let eligible = 0;
      for (let d = 1; d <= elapsed; d++) {
        const wd = new Date(
          Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, d)
        ).getUTCDay();
        if (!offs.includes(wd)) eligible++;
      }
      r.absentDays = round2(
        Math.max(0, eligible - r.presentDays - r.paidLeaveDays - r.unpaidLeaveDays)
      );
    }

    // Commissions summary
    const commissions: CommissionSummaryRow[] = base
      .map((b) => {
        const storeCommission = storeCommByStaff.get(b.id) ?? 0;
        const ptSessions = ptDoneByStaff.get(b.id) ?? 0;
        const ptEarnings = round2(ptSessions * toNum(payrollById.get(b.id)?.perSessionRate));
        const manualCommission = manualCommByStaff.get(b.id) ?? 0;
        const rt = ratingByStaff.get(b.id);
        const st = ptStatusByTrainer.get(b.id);
        return {
          staffId: b.id,
          staffName: b.name,
          storeCommission: round2(storeCommission),
          ptSessions,
          ptEarnings,
          manualCommission: round2(manualCommission),
          total: round2(storeCommission + ptEarnings + manualCommission),
          ratingAvg: rt?.avg ?? 0,
          ratingCount: rt?.count ?? 0,
          noShowPct: st && st.total > 0 ? round2((st.missed / st.total) * 100) : 0,
        };
      })
      .filter((c) => c.total > 0 || c.ptSessions > 0);

    // Alerts
    const alerts: StaffAlert[] = [];
    const pushAlert = (a: Omit<StaffAlert, "id">) =>
      alerts.push({ id: `${a.kind}:${a.staffId ?? "gym"}:${a.date ?? ""}`, ...a });

    for (const b of base) {
      const r = rows.find((x) => x.id === b.id);
      if (!r) continue;
      if (r.isActive && r.todayStatus === "absent") {
        pushAlert({
          kind: "absent_today",
          severity: "red",
          staffId: b.id,
          staffName: b.name,
          message: `${b.name} is absent today without approved leave`,
        });
      }
      if (r.todayStatus === "late") {
        pushAlert({
          kind: "late_today",
          severity: "yellow",
          staffId: b.id,
          staffName: b.name,
          message: `${b.name} checked in late today`,
        });
      }
      if (r.isActive && !r.bankOrUpiSet) {
        pushAlert({
          kind: "missing_bank",
          severity: "yellow",
          staffId: b.id,
          staffName: b.name,
          message: `${b.name} has no bank account / UPI for salary`,
        });
      }
      if (r.documentCount === 0) {
        pushAlert({
          kind: "missing_docs",
          severity: "yellow",
          staffId: b.id,
          staffName: b.name,
          message: `${b.name} has no ID documents uploaded`,
        });
      }
      const probationDays = daysUntil(b.probationEnd);
      if (probationDays != null && probationDays >= 0 && probationDays <= 30) {
        pushAlert({
          kind: "probation_end",
          severity: probationDays <= 7 ? "red" : "yellow",
          staffId: b.id,
          staffName: b.name,
          message: `${b.name}'s probation ends in ${probationDays} day(s)`,
          date: b.probationEnd ?? undefined,
        });
      }
      const bday = upcomingAnniversary(b.dob, today, 7);
      if (bday) {
        pushAlert({
          kind: "birthday",
          severity: "green",
          staffId: b.id,
          staffName: b.name,
          message: `${b.name}'s birthday is ${bday.daysAway === 0 ? "today" : `in ${bday.daysAway} day(s)`}`,
          date: bday.date,
        });
      }
      if (r.pendingSalary > 0) {
        pushAlert({
          kind: "salary_pending",
          severity: "yellow",
          staffId: b.id,
          staffName: b.name,
          message: `₹${r.pendingSalary.toLocaleString("en-IN")} salary pending for ${b.name}`,
        });
      }
      if (r.openAdvance > 0) {
        pushAlert({
          kind: "advance_open",
          severity: "yellow",
          staffId: b.id,
          staffName: b.name,
          message: `₹${r.openAdvance.toLocaleString("en-IN")} advance balance for ${b.name}`,
        });
      }
    }
    for (const c of certRows) {
      if (!inScope(c.staffId)) continue;
      const d = daysUntil(c.expiryDate);
      if (d != null && d <= 30) {
        pushAlert({
          kind: "cert_expiry",
          severity: d < 0 ? "red" : "yellow",
          staffId: c.staffId,
          staffName: nameById.get(c.staffId) ?? undefined,
          message: `${c.name} ${d < 0 ? "expired" : `expires in ${d} day(s)`} for ${nameById.get(c.staffId) ?? "staff"}`,
          date: c.expiryDate ?? undefined,
        });
      }
    }
    for (const d of docRows) {
      if (!inScope(d.staffId)) continue;
      const days = daysUntil(d.expiryDate);
      if (days != null && days <= 30) {
        pushAlert({
          kind: "doc_expiry",
          severity: days < 0 ? "red" : "yellow",
          staffId: d.staffId,
          staffName: nameById.get(d.staffId) ?? undefined,
          message: `${d.docType.toUpperCase()} ${days < 0 ? "expired" : `expires in ${days} day(s)`} for ${nameById.get(d.staffId) ?? "staff"}`,
          date: d.expiryDate ?? undefined,
        });
      }
    }

    const severityRank = { red: 0, yellow: 1, green: 2 };
    alerts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

    const leaves: LeaveRow[] = leaveRowsRaw
      .filter((l) => inScope(l.staffId))
      .map((l) => ({
        ...l,
        staffName: nameById.get(l.staffId) ?? "Staff",
        days: toNum(l.days),
        createdAt: l.createdAt.toISOString(),
      }));

    const dashPayslips: PayslipRow[] = payslipRows
      .filter((p) => inScope(p.staffId))
      .map((p) => ({
      id: p.id,
      staffId: p.staffId,
      staffName: nameById.get(p.staffId) ?? "Staff",
      month: p.month,
      baseSalary: toNum(p.baseSalary),
      presentDays: toNum(p.presentDays),
      paidLeaveDays: toNum(p.paidLeaveDays),
      unpaidLeaveDays: toNum(p.unpaidLeaveDays),
      absentDays: toNum(p.absentDays),
      overtimePay: toNum(p.overtimePay),
      ptEarnings: toNum(p.ptEarnings),
      commissionAmount: toNum(p.commissionAmount),
      bonus: toNum(p.bonus),
      absentDeduction: toNum(p.absentDeduction),
      lateDeduction: toNum(p.lateDeduction),
      advanceRecovery: toNum(p.advanceRecovery),
      otherDeduction: toNum(p.otherDeduction),
      gross: toNum(p.gross),
      deductions: toNum(p.deductions),
      net: toNum(p.net),
      status: p.status,
      paidAmount: toNum(p.paidAmount),
    }));

    const advances: AdvanceRow[] = advanceRows
      .filter((a) => inScope(a.staffId))
      .map((a) => ({
      id: a.id,
      staffId: a.staffId,
      staffName: nameById.get(a.staffId) ?? "Staff",
      amount: toNum(a.amount),
      givenOn: a.givenOn,
      monthlyRecovery: toNum(a.monthlyRecovery),
      recovered: toNum(a.recovered),
      balance: toNum(a.balance),
      status: a.status,
      notes: a.notes,
    }));

    const documents: DocumentRow[] = docRows
      .filter((d) => inScope(d.staffId))
      .map((d) => ({
      id: d.id,
      staffId: d.staffId,
      staffName: nameById.get(d.staffId) ?? "Staff",
      docType: d.docType,
      numberMasked: d.numberMasked,
      fileName: d.fileName,
      fileUrl: d.fileUrl,
      expiryDate: d.expiryDate,
      uploadedAt: d.uploadedAt.toISOString(),
    }));

    const certifications: CertificationRow[] = certRows
      .filter((c) => inScope(c.staffId))
      .map((c) => ({
      id: c.id,
      staffId: c.staffId,
      staffName: nameById.get(c.staffId) ?? "Staff",
      name: c.name,
      issuer: c.issuer,
      number: c.number,
      issueDate: c.issueDate,
      expiryDate: c.expiryDate,
      fileUrl: c.fileUrl,
    }));

    const roster: RosterRow[] = rosterRows
      .filter((r) => inScope(r.staffId))
      .map((r) => ({
      id: r.id,
      staffId: r.staffId,
      staffName: nameById.get(r.staffId) ?? "Staff",
      workDate: r.workDate,
      shiftId: r.shiftId,
      shiftName: r.shiftName,
      startTime: r.startTime,
      endTime: r.endTime,
      note: r.note,
    }));

    const birthdays: BirthdayRow[] = [];
    for (const b of base) {
      const bd = upcomingAnniversary(b.dob, today, 7);
      if (bd) birthdays.push({ staffId: b.id, name: b.name, date: bd.date, daysAway: bd.daysAway, type: "birthday" });
      const ann = upcomingAnniversary(b.joiningDate, today, 7);
      if (ann) birthdays.push({ staffId: b.id, name: b.name, date: ann.date, daysAway: ann.daysAway, type: "anniversary" });
    }
    birthdays.sort((a, b) => a.daysAway - b.daysAway);

    const presentToday = rows.filter((r) => r.todayStatus === "present" || r.todayStatus === "late").length;

    return {
      month,
      stats: {
        total: base.length,
        active: base.filter((b) => b.isActive).length,
        presentToday,
        absentToday: rows.filter((r) => r.isActive && r.todayStatus === "absent").length,
        onLeaveToday: rows.filter((r) => r.todayStatus === "leave").length,
        activeTrainers: base.filter((b) => b.isActive && b.preset === "trainer").length,
        monthlyPayroll: round2(monthlyPayroll),
        pendingSalary: round2(pendingSalaryTotal),
      },
      alerts: alerts.slice(0, 60),
      rows,
      leaves,
      payslips: dashPayslips,
      advances,
      documents,
      certifications,
      roster,
      shifts: shiftRows.map((s) => ({
        id: s.id,
        name: s.name,
        startTime: s.startTime,
        endTime: s.endTime,
        graceMinutes: s.graceMinutes,
      })),
      leaveTypes: leaveTypeRows.map((t) => ({
        id: t.id,
        name: t.name,
        paid: t.paid,
        yearlyQuota: t.yearlyQuota,
      })),
      commissions,
      birthdays,
      weekStart,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Individual profile                                                  */
/* ------------------------------------------------------------------ */

export async function getStaffProfileDetail(
  gymId: string,
  staffId: string,
  month: string = currentMonthIST()
): Promise<StaffProfileDetail | null> {
  const dashboard = await getStaffDashboard(gymId, month);
  const row = dashboard.rows.find((r) => r.id === staffId);
  if (!row) return null;

  return withTenant(gymId, async (tx) => {
    const [pay] = await tx
      .select()
      .from(staffPayrollSettings)
      .where(and(eq(staffPayrollSettings.staffId, staffId), eq(staffPayrollSettings.gymId, gymId)))
      .limit(1);
    const [trainer] = await tx
      .select()
      .from(staffTrainerProfiles)
      .where(and(eq(staffTrainerProfiles.staffId, staffId), eq(staffTrainerProfiles.gymId, gymId)))
      .limit(1);

    const att = await tx
      .select()
      .from(staffAttendance)
      .where(and(eq(staffAttendance.gymId, gymId), eq(staffAttendance.staffId, staffId)))
      .orderBy(desc(staffAttendance.inAt))
      .limit(120);

    const leaves = await tx
      .select({
        id: leaveRequests.id,
        staffId: leaveRequests.staffId,
        typeName: leaveTypes.name,
        paid: leaveTypes.paid,
        fromDate: leaveRequests.fromDate,
        toDate: leaveRequests.toDate,
        days: leaveRequests.days,
        reason: leaveRequests.reason,
        status: leaveRequests.status,
        replacementStaffId: leaveRequests.replacementStaffId,
        createdAt: leaveRequests.createdAt,
      })
      .from(leaveRequests)
      .innerJoin(leaveTypes, eq(leaveTypes.id, leaveRequests.typeId))
      .where(and(eq(leaveRequests.gymId, gymId), eq(leaveRequests.staffId, staffId)))
      .orderBy(desc(leaveRequests.createdAt))
      .limit(60);

    const balances = await tx
      .select({
        id: leaveBalances.id,
        typeId: leaveBalances.typeId,
        typeName: leaveTypes.name,
        paid: leaveTypes.paid,
        year: leaveBalances.year,
        quota: leaveBalances.quota,
        used: leaveBalances.used,
      })
      .from(leaveBalances)
      .innerJoin(leaveTypes, eq(leaveTypes.id, leaveBalances.typeId))
      .where(and(eq(leaveBalances.gymId, gymId), eq(leaveBalances.staffId, staffId)));

    const slips = await tx
      .select()
      .from(payslips)
      .where(and(eq(payslips.gymId, gymId), eq(payslips.staffId, staffId)))
      .orderBy(desc(payslips.month))
      .limit(36);

    const pays = await tx
      .select()
      .from(salaryPayments)
      .where(and(eq(salaryPayments.gymId, gymId), eq(salaryPayments.staffId, staffId)))
      .orderBy(desc(salaryPayments.paidOn))
      .limit(60);

    const advances = await tx
      .select()
      .from(staffAdvances)
      .where(and(eq(staffAdvances.gymId, gymId), eq(staffAdvances.staffId, staffId)))
      .orderBy(desc(staffAdvances.givenOn));

    const incs = await tx
      .select()
      .from(staffIncrements)
      .where(and(eq(staffIncrements.gymId, gymId), eq(staffIncrements.staffId, staffId)))
      .orderBy(desc(staffIncrements.effectiveDate));

    const docs = await tx
      .select()
      .from(staffDocuments)
      .where(
        and(
          eq(staffDocuments.gymId, gymId),
          eq(staffDocuments.staffId, staffId),
          isNull(staffDocuments.deletedAt)
        )
      )
      .orderBy(desc(staffDocuments.uploadedAt));

    const certs = await tx
      .select()
      .from(staffCertifications)
      .where(
        and(
          eq(staffCertifications.gymId, gymId),
          eq(staffCertifications.staffId, staffId),
          isNull(staffCertifications.deletedAt)
        )
      )
      .orderBy(desc(staffCertifications.createdAt));

    const warns = await tx
      .select()
      .from(staffWarnings)
      .where(and(eq(staffWarnings.gymId, gymId), eq(staffWarnings.staffId, staffId)))
      .orderBy(desc(staffWarnings.createdAt))
      .limit(50);

    const notes = await tx
      .select()
      .from(staffNotes)
      .where(and(eq(staffNotes.gymId, gymId), eq(staffNotes.staffId, staffId)))
      .orderBy(desc(staffNotes.createdAt))
      .limit(50);

    const ratings = await tx
      .select()
      .from(staffRatings)
      .where(and(eq(staffRatings.gymId, gymId), eq(staffRatings.staffId, staffId)))
      .orderBy(desc(staffRatings.createdAt))
      .limit(50);

    const activity = await tx
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entity: auditLogs.entity,
        entityId: auditLogs.entityId,
        actorName: users.name,
        at: auditLogs.at,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.actorId))
      .where(
        and(
          eq(auditLogs.gymId, gymId),
          or(eq(auditLogs.actorId, row.userId), eq(auditLogs.entityId, staffId))
        )
      )
      .orderBy(desc(auditLogs.at))
      .limit(60);

    const ptRows = await tx
      .select({
        memberName: users.name,
        sessionsLeft: sql<number>`(${ptPacks.sessionsTotal} - ${ptPacks.sessionsUsed})::int`,
        expiry: ptPacks.expiry,
      })
      .from(ptPacks)
      .innerJoin(members, eq(members.id, ptPacks.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .where(and(eq(members.gymId, gymId), eq(ptPacks.trainerId, staffId)))
      .orderBy(asc(ptPacks.expiry));

    return {
      row,
      payroll: {
        salaryType: pay?.salaryType ?? row.salaryType,
        monthlySalary: pay ? toNum(pay.monthlySalary) : row.monthlySalary,
        perSessionRate: toNum(pay?.perSessionRate),
        commissionPercent: toNum(pay?.commissionPercent),
        productCommissionPercent: toNum(pay?.productCommissionPercent),
        overtimeRate: toNum(pay?.overtimeRate),
        lateDeductionPerHour: toNum(pay?.lateDeductionPerHour),
        paymentMode: pay?.paymentMode ?? "bank",
        bankAccountMasked: pay?.bankAccountEnc ? maskSecret(decryptField(pay.bankAccountEnc)) : null,
        ifsc: pay?.ifsc ?? null,
        upiId: pay?.upiId ?? null,
        canViewRevenue: pay?.canViewRevenue ?? false,
      },
      trainer: {
        specializations: trainer?.specializations ?? row.specializations,
        experienceYears: trainer?.experienceYears ?? 0,
        capacity: trainer?.capacity ?? row.capacity,
        bio: trainer?.bio ?? null,
        showOnApp: trainer?.showOnApp ?? true,
      },
      attendance: att.map((a) => ({
        id: a.id,
        staffId: a.staffId,
        staffName: row.name,
        workDate: a.workDate,
        inAt: a.inAt.toISOString(),
        outAt: a.outAt?.toISOString() ?? null,
        hours:
          a.outAt != null
            ? Math.round(((a.outAt.getTime() - a.inAt.getTime()) / 3_600_000) * 100) / 100
            : 0,
        status: a.status,
        method: a.method,
        lateMinutes: a.lateMinutes,
        overtimeMinutes: a.overtimeMinutes,
        editReason: a.editReason,
      })),
      leaveRequests: leaves.map((l) => ({
        ...l,
        staffName: row.name,
        days: toNum(l.days),
        createdAt: l.createdAt.toISOString(),
      })),
      leaveBalances: balances.map((b) => ({
        id: b.id,
        typeId: b.typeId,
        typeName: b.typeName,
        paid: b.paid,
        year: b.year,
        quota: toNum(b.quota),
        used: toNum(b.used),
      })),
      payslips: slips.map((p) => ({
        id: p.id,
        staffId: p.staffId,
        staffName: row.name,
        month: p.month,
        baseSalary: toNum(p.baseSalary),
        presentDays: toNum(p.presentDays),
        paidLeaveDays: toNum(p.paidLeaveDays),
        unpaidLeaveDays: toNum(p.unpaidLeaveDays),
        absentDays: toNum(p.absentDays),
        overtimePay: toNum(p.overtimePay),
        ptEarnings: toNum(p.ptEarnings),
        commissionAmount: toNum(p.commissionAmount),
        bonus: toNum(p.bonus),
        absentDeduction: toNum(p.absentDeduction),
        lateDeduction: toNum(p.lateDeduction),
        advanceRecovery: toNum(p.advanceRecovery),
        otherDeduction: toNum(p.otherDeduction),
        gross: toNum(p.gross),
        deductions: toNum(p.deductions),
        net: toNum(p.net),
        status: p.status,
        paidAmount: toNum(p.paidAmount),
      })),
      payments: pays.map((p) => ({
        id: p.id,
        staffId: p.staffId,
        staffName: row.name,
        payslipId: p.payslipId,
        amount: toNum(p.amount),
        mode: p.mode,
        reference: p.reference,
        paidOn: p.paidOn,
      })),
      advances: advances.map((a) => ({
        id: a.id,
        staffId: a.staffId,
        staffName: row.name,
        amount: toNum(a.amount),
        givenOn: a.givenOn,
        monthlyRecovery: toNum(a.monthlyRecovery),
        recovered: toNum(a.recovered),
        balance: toNum(a.balance),
        status: a.status,
        notes: a.notes,
      })),
      increments: incs.map((i) => ({
        id: i.id,
        oldSalary: toNum(i.oldSalary),
        newSalary: toNum(i.newSalary),
        effectiveDate: i.effectiveDate,
        reason: i.reason,
        createdAt: i.createdAt.toISOString(),
      })),
      documents: docs.map((d) => ({
        id: d.id,
        staffId: d.staffId,
        staffName: row.name,
        docType: d.docType,
        numberMasked: d.numberMasked,
        fileName: d.fileName,
        fileUrl: d.fileUrl,
        expiryDate: d.expiryDate,
        uploadedAt: d.uploadedAt.toISOString(),
      })),
      certifications: certs.map((c) => ({
        id: c.id,
        staffId: c.staffId,
        staffName: row.name,
        name: c.name,
        issuer: c.issuer,
        number: c.number,
        issueDate: c.issueDate,
        expiryDate: c.expiryDate,
        fileUrl: c.fileUrl,
      })),
      warnings: warns.map((w) => ({
        id: w.id,
        note: w.note,
        severity: w.severity,
        createdAt: w.createdAt.toISOString(),
      })),
      notes: notes.map((n) => ({ id: n.id, note: n.note, createdAt: n.createdAt.toISOString() })),
      ratings: ratings.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt.toISOString(),
      })),
      activity: activity.map((a) => ({
        id: a.id,
        action: a.action,
        entity: a.entity,
        entityId: a.entityId,
        actorName: a.actorName,
        at: a.at.toISOString(),
      })),
      commission:
        dashboard.commissions.find((c) => c.staffId === staffId) ?? {
          staffId,
          staffName: row.name,
          storeCommission: 0,
          ptSessions: 0,
          ptEarnings: 0,
          manualCommission: 0,
          total: 0,
          ratingAvg: 0,
          ratingCount: 0,
          noShowPct: 0,
        },
      ptMembers: ptRows.map((p) => ({
        memberName: p.memberName,
        sessionsLeft: toNum(p.sessionsLeft),
        expiry: p.expiry,
      })),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Mutations                                                           */
/* ------------------------------------------------------------------ */

export async function nextEmployeeId(gymId: string): Promise<string> {
  return withTenant(gymId, async (tx) => {
    const [gym] = await tx
      .select({ name: gyms.name })
      .from(gyms)
      .where(eq(gyms.id, gymId))
      .limit(1);
    const prefix = `${(gym?.name ?? "GYM").replace(/[^A-Za-z0-9]/g, "").slice(0, 6).toUpperCase() || "GYM"}-ST-`;
    const [maxRow] = await tx
      .select({ max: sql<string>`coalesce(max(${staff.employeeId}), '')` })
      .from(staff)
      .where(sql`${staff.gymId} = ${gymId} and ${staff.employeeId} like ${prefix + "%"}`);
    const n = Number((maxRow?.max ?? "").slice(prefix.length)) || 0;
    return `${prefix}${String(n + 1).padStart(3, "0")}`;
  });
}

export async function saveEmploymentMeta(
  gymId: string,
  staffId: string,
  input: {
    employeeId?: string;
    joiningDate?: string;
    employmentType?: string;
    probationEnd?: string;
    weeklyOff?: string[];
  }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(staff)
      .set({
        ...(input.employeeId !== undefined ? { employeeId: input.employeeId || null } : {}),
        ...(input.joiningDate !== undefined ? { joiningDate: input.joiningDate || null } : {}),
        ...(input.employmentType ? { employmentType: input.employmentType } : {}),
        ...(input.probationEnd !== undefined ? { probationEnd: input.probationEnd || null } : {}),
        ...(input.weeklyOff ? { weeklyOff: input.weeklyOff } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(staff.id, staffId), eq(staff.gymId, gymId)))
      .returning({ id: staff.id });
    if (!updated.length) throw new StaffHrError("Staff member not found");
  });
}

export async function savePayrollSettings(
  gymId: string,
  staffId: string,
  input: {
    salaryType: string;
    monthlySalary?: number;
    perSessionRate: number;
    commissionPercent: number;
    productCommissionPercent: number;
    overtimeRate: number;
    lateDeductionPerHour: number;
    paymentMode: string;
    bankAccount?: string;
    ifsc?: string;
    upiId?: string;
    canViewRevenue: boolean;
  }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const existing = await tx
      .select({
        staffId: staffPayrollSettings.staffId,
        bankAccountEnc: staffPayrollSettings.bankAccountEnc,
        ifsc: staffPayrollSettings.ifsc,
        upiId: staffPayrollSettings.upiId,
        monthlySalary: staffPayrollSettings.monthlySalary,
        paymentMode: staffPayrollSettings.paymentMode,
      })
      .from(staffPayrollSettings)
      .where(eq(staffPayrollSettings.staffId, staffId))
      .limit(1);
    const bankAccountEnc =
      input.bankAccount != null && input.bankAccount !== ""
        ? encryptField(input.bankAccount.replace(/\s+/g, ""))
        : existing[0]?.bankAccountEnc ?? null;
    const values = {
      gymId,
      salaryType: input.salaryType,
      monthlySalary:
        input.monthlySalary != null ? String(input.monthlySalary) : existing[0]?.monthlySalary ?? "0",
      perSessionRate: String(input.perSessionRate),
      commissionPercent: String(input.commissionPercent),
      productCommissionPercent: String(input.productCommissionPercent),
      overtimeRate: String(input.overtimeRate),
      lateDeductionPerHour: String(input.lateDeductionPerHour),
      paymentMode: input.paymentMode || existing[0]?.paymentMode || "bank",
      bankAccountEnc,
      // `undefined` keeps the stored value; an explicit string (even "") sets it.
      ifsc: input.ifsc === undefined ? existing[0]?.ifsc ?? null : input.ifsc || null,
      upiId: input.upiId === undefined ? existing[0]?.upiId ?? null : input.upiId || null,
      canViewRevenue: input.canViewRevenue,
      updatedAt: new Date(),
    };
    if (existing.length) {
      await tx.update(staffPayrollSettings).set(values).where(eq(staffPayrollSettings.staffId, staffId));
    } else {
      await tx.insert(staffPayrollSettings).values({ staffId, ...values });
    }
    // Keep the staff row's legacy salary fields in sync for the list UI.
    const [srow] = await tx
      .select({ salaryJson: staff.salaryJson })
      .from(staff)
      .where(eq(staff.id, staffId))
      .limit(1);
    const sj = srow?.salaryJson && typeof srow.salaryJson === "object" ? (srow.salaryJson as Record<string, unknown>) : {};
    await tx
      .update(staff)
      .set({
        salaryJson: { ...sj, amount: input.monthlySalary },
        updatedAt: new Date(),
      })
      .where(eq(staff.id, staffId));
  });
}

export async function saveTrainerProfile(
  gymId: string,
  staffId: string,
  input: {
    specializations: string[];
    experienceYears: number;
    capacity: number;
    bio?: string;
    showOnApp: boolean;
  }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const values = {
      gymId,
      specializations: input.specializations,
      experienceYears: input.experienceYears,
      capacity: Math.max(1, input.capacity),
      bio: input.bio || null,
      showOnApp: input.showOnApp,
      updatedAt: new Date(),
    };
    const [existing] = await tx
      .select({ staffId: staffTrainerProfiles.staffId })
      .from(staffTrainerProfiles)
      .where(eq(staffTrainerProfiles.staffId, staffId))
      .limit(1);
    if (existing) {
      await tx.update(staffTrainerProfiles).set(values).where(eq(staffTrainerProfiles.staffId, staffId));
    } else {
      await tx.insert(staffTrainerProfiles).values({ staffId, ...values });
    }
  });
}

export async function updateStaffPermissions(
  gymId: string,
  staffId: string,
  permissions: Permission[],
  actorStaffId: string | null
): Promise<void> {
  if (actorStaffId && actorStaffId === staffId) {
    throw new StaffHrError("You cannot change your own permissions");
  }
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(staff)
      .set({ permissionsJson: permissions, updatedAt: new Date() })
      .where(and(eq(staff.id, staffId), eq(staff.gymId, gymId)))
      .returning({ id: staff.id });
    if (!updated.length) throw new StaffHrError("Staff member not found");
  });
}

export async function addStaffDocument(
  gymId: string,
  input: {
    staffId: string;
    docType: string;
    number?: string;
    fileName?: string;
    fileUrl?: string;
    expiryDate?: string;
    uploadedBy: string;
  }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const clean = input.number?.replace(/\s+/g, "") ?? "";
    // The add/edit staff drawer re-sends the same profile fields on every save;
    // never stack duplicate documents for the same file/number.
    const [dup] = await tx
      .select({ id: staffDocuments.id })
      .from(staffDocuments)
      .where(
        and(
          eq(staffDocuments.staffId, input.staffId),
          eq(staffDocuments.docType, input.docType),
          isNull(staffDocuments.deletedAt),
          input.fileUrl
            ? eq(staffDocuments.fileUrl, input.fileUrl)
            : sql`coalesce(${staffDocuments.numberMasked}, '') = ${clean ? maskSecret(clean) : ""}`
        )
      )
      .limit(1);
    if (dup) return;
    await tx.insert(staffDocuments).values({
      gymId,
      staffId: input.staffId,
      docType: input.docType,
      numberMasked: clean ? maskSecret(clean) : null,
      numberEnc: clean ? encryptField(clean) : null,
      fileName: input.fileName || null,
      fileUrl: input.fileUrl || null,
      expiryDate: input.expiryDate || null,
      uploadedBy: input.uploadedBy,
    });
  });
}

export async function removeStaffDocument(gymId: string, documentId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(staffDocuments)
      .set({ deletedAt: new Date() })
      .where(and(eq(staffDocuments.id, documentId), eq(staffDocuments.gymId, gymId)))
      .returning({ id: staffDocuments.id });
    if (!updated.length) throw new StaffHrError("Document not found");
  });
}

export async function addCertification(
  gymId: string,
  input: {
    staffId: string;
    name: string;
    issuer?: string;
    number?: string;
    issueDate?: string;
    expiryDate?: string;
    fileUrl?: string;
  }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [dup] = await tx
      .select({ id: staffCertifications.id })
      .from(staffCertifications)
      .where(
        and(
          eq(staffCertifications.staffId, input.staffId),
          eq(staffCertifications.name, input.name),
          isNull(staffCertifications.deletedAt)
        )
      )
      .limit(1);
    if (dup) return;
    await tx.insert(staffCertifications).values({
      gymId,
      staffId: input.staffId,
      name: input.name,
      issuer: input.issuer || null,
      number: input.number || null,
      issueDate: input.issueDate || null,
      expiryDate: input.expiryDate || null,
      fileUrl: input.fileUrl || null,
    });
  });
}

export async function removeCertification(gymId: string, certificationId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(staffCertifications)
      .set({ deletedAt: new Date() })
      .where(and(eq(staffCertifications.id, certificationId), eq(staffCertifications.gymId, gymId)))
      .returning({ id: staffCertifications.id });
    if (!updated.length) throw new StaffHrError("Certification not found");
  });
}

/** Seeds the default leave types for a gym once, then returns them. */
export async function ensureLeaveTypes(gymId: string): Promise<LeaveTypeRow[]> {
  return withTenant(gymId, async (tx) => {
    const existing = await tx.select().from(leaveTypes).where(eq(leaveTypes.gymId, gymId));
    if (existing.length === 0) {
      await tx.insert(leaveTypes).values([
        { gymId, name: "Casual", paid: true, yearlyQuota: 12 },
        { gymId, name: "Sick", paid: true, yearlyQuota: 12 },
        { gymId, name: "Paid", paid: true, yearlyQuota: 15 },
        { gymId, name: "Unpaid", paid: false, yearlyQuota: 0 },
      ]);
    }
    const rows = await tx.select().from(leaveTypes).where(eq(leaveTypes.gymId, gymId)).orderBy(asc(leaveTypes.name));
    return rows.map((t) => ({ id: t.id, name: t.name, paid: t.paid, yearlyQuota: t.yearlyQuota }));
  });
}

export async function requestLeave(
  gymId: string,
  input: {
    staffId: string;
    typeId: string;
    fromDate: string;
    toDate: string;
    reason?: string;
    replacementStaffId?: string;
  }
): Promise<void> {
  const days = leaveDaysBetween(input.fromDate, input.toDate);
  if (days <= 0) throw new StaffHrError("Enter a valid leave date range");
  await withTenant(gymId, async (tx) => {
    const [type] = await tx
      .select()
      .from(leaveTypes)
      .where(and(eq(leaveTypes.id, input.typeId), eq(leaveTypes.gymId, gymId)))
      .limit(1);
    if (!type) throw new StaffHrError("Leave type not found");

    if (type.yearlyQuota > 0) {
      const year = Number(input.fromDate.slice(0, 4));
      const [bal] = await tx
        .select()
        .from(leaveBalances)
        .where(
          and(
            eq(leaveBalances.staffId, input.staffId),
            eq(leaveBalances.typeId, input.typeId),
            eq(leaveBalances.year, year)
          )
        )
        .limit(1);
      const used = toNum(bal?.used);
      if (used + days > type.yearlyQuota) {
        throw new StaffHrError(
          `${type.name} leave balance is only ${round2(type.yearlyQuota - used)} day(s)`
        );
      }
    }

    const overlapping = await tx
      .select({ id: leaveRequests.id })
      .from(leaveRequests)
      .where(
        and(
          eq(leaveRequests.staffId, input.staffId),
          inArray(leaveRequests.status, ["pending", "approved"]),
          lte(leaveRequests.fromDate, input.toDate),
          gte(leaveRequests.toDate, input.fromDate)
        )
      )
      .limit(1);
    if (overlapping.length) throw new StaffHrError("A leave request already covers these dates");

    await tx.insert(leaveRequests).values({
      gymId,
      staffId: input.staffId,
      typeId: input.typeId,
      fromDate: input.fromDate,
      toDate: input.toDate,
      days: String(days),
      reason: input.reason?.trim() || null,
      replacementStaffId: input.replacementStaffId || null,
    });
  });
}

export async function decideLeave(
  gymId: string,
  input: {
    leaveId: string;
    decision: "approved" | "rejected";
    approverUserId: string;
    replacementStaffId?: string;
  }
): Promise<{ staffId: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select()
      .from(leaveRequests)
      .where(and(eq(leaveRequests.id, input.leaveId), eq(leaveRequests.gymId, gymId)))
      .limit(1);
    if (!row) throw new StaffHrError("Leave request not found");
    if (row.status !== "pending") throw new StaffHrError("This leave request is already decided");
    // Maker-checker: apni hi leave approve/reject na kar sake.
    const [approverStaff] = await tx
      .select({ id: staff.id })
      .from(staff)
      .where(and(eq(staff.userId, input.approverUserId), eq(staff.gymId, gymId)))
      .limit(1);
    if (approverStaff?.id === row.staffId) {
      throw new StaffHrError("Apni leave khud approve ya reject nahi kar sakte");
    }

    await tx
      .update(leaveRequests)
      .set({
        status: input.decision,
        approvedBy: input.approverUserId,
        decidedAt: new Date(),
        replacementStaffId: input.replacementStaffId || row.replacementStaffId,
        updatedAt: new Date(),
      })
      .where(eq(leaveRequests.id, input.leaveId));

    if (input.decision === "approved") {
      const year = Number(row.fromDate.slice(0, 4));
      const [bal] = await tx
        .select()
        .from(leaveBalances)
        .where(
          and(
            eq(leaveBalances.staffId, row.staffId),
            eq(leaveBalances.typeId, row.typeId),
            eq(leaveBalances.year, year)
          )
        )
        .limit(1);
      if (bal) {
        await tx
          .update(leaveBalances)
          .set({ used: sql`${leaveBalances.used} + ${toNum(row.days)}` })
          .where(eq(leaveBalances.id, bal.id));
      } else {
        const [type] = await tx.select().from(leaveTypes).where(eq(leaveTypes.id, row.typeId)).limit(1);
        await tx.insert(leaveBalances).values({
          gymId,
          staffId: row.staffId,
          typeId: row.typeId,
          year,
          quota: String(type?.yearlyQuota ?? 0),
          used: String(toNum(row.days)),
        });
      }
    }
    return { staffId: row.staffId };
  });
}

export async function saveRosterShift(
  gymId: string,
  input: { staffId: string; workDate: string; shiftId: string | null; note?: string; actorUserId: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ id: shiftRoster.id })
      .from(shiftRoster)
      .where(and(eq(shiftRoster.staffId, input.staffId), eq(shiftRoster.workDate, input.workDate)))
      .limit(1);
    if (input.shiftId === null && !input.note) {
      if (existing) await tx.delete(shiftRoster).where(eq(shiftRoster.id, existing.id));
      return;
    }
    if (existing) {
      await tx
        .update(shiftRoster)
        .set({ shiftId: input.shiftId, note: input.note || null, updatedAt: new Date() })
        .where(eq(shiftRoster.id, existing.id));
    } else {
      await tx.insert(shiftRoster).values({
        gymId,
        staffId: input.staffId,
        workDate: input.workDate,
        shiftId: input.shiftId,
        note: input.note || null,
        createdBy: input.actorUserId,
      });
    }
  });
}

export async function createShift(
  gymId: string,
  input: { name: string; startTime: string; endTime: string; graceMinutes?: number }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ id: shifts.id })
      .from(shifts)
      .where(and(eq(shifts.gymId, gymId), eq(shifts.name, input.name.trim())))
      .limit(1);
    if (existing) throw new StaffHrError("A shift with this name already exists");
    await tx.insert(shifts).values({
      gymId,
      name: input.name.trim(),
      startTime: input.startTime,
      endTime: input.endTime,
      graceMinutes: Math.min(120, Math.max(0, input.graceMinutes ?? 10)),
    });
  });
}

/** Manual attendance entry / correction. Reason is mandatory for edits. */
export async function markAttendance(
  gymId: string,
  input: {
    staffId: string;
    workDate: string;
    status: string;
    inAt?: string;
    outAt?: string;
    notes?: string;
    editedBy: string;
    editReason?: string;
  }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ id: staffAttendance.id })
      .from(staffAttendance)
      .where(
        and(
          eq(staffAttendance.gymId, gymId),
          eq(staffAttendance.staffId, input.staffId),
          eq(staffAttendance.workDate, input.workDate)
        )
      )
      .orderBy(desc(staffAttendance.inAt))
      .limit(1);

    if (existing) {
      if (!input.editReason?.trim()) {
        throw new StaffHrError("A reason is required to edit attendance");
      }
      await tx
        .update(staffAttendance)
        .set({
          status: input.status,
          inAt: input.inAt ? new Date(input.inAt) : undefined,
          outAt: input.outAt ? new Date(input.outAt) : undefined,
          notes: input.notes || null,
          editedBy: input.editedBy,
          editReason: input.editReason.trim(),
          updatedAt: new Date(),
        })
        .where(eq(staffAttendance.id, existing.id));
    } else {
      await tx.insert(staffAttendance).values({
        gymId,
        staffId: input.staffId,
        workDate: input.workDate,
        inAt: input.inAt ? new Date(input.inAt) : new Date(),
        outAt: input.outAt ? new Date(input.outAt) : null,
        status: input.status,
        method: "manual",
        notes: input.notes || null,
        editedBy: input.editedBy,
        editReason: input.editReason || null,
      });
    }
  });
}

export async function recordAdvance(
  gymId: string,
  input: {
    staffId: string;
    amount: number;
    givenOn: string;
    monthlyRecovery?: number;
    notes?: string;
    createdBy: string;
  }
): Promise<void> {
  if (input.amount <= 0) throw new StaffHrError("Enter an advance amount");
  await withTenant(gymId, async (tx) => {
    await tx.insert(staffAdvances).values({
      gymId,
      staffId: input.staffId,
      amount: String(input.amount),
      givenOn: input.givenOn,
      monthlyRecovery: String(Math.max(0, input.monthlyRecovery ?? 0)),
      balance: String(input.amount),
      notes: input.notes || null,
      createdBy: input.createdBy,
    });
  });
}

export async function recoverAdvance(
  gymId: string,
  advanceId: string,
  amount: number
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select()
      .from(staffAdvances)
      .where(and(eq(staffAdvances.id, advanceId), eq(staffAdvances.gymId, gymId)))
      .limit(1);
    if (!row) throw new StaffHrError("Advance not found");
    const recover = Math.min(Math.max(0, amount), toNum(row.balance));
    if (recover <= 0) throw new StaffHrError("Nothing left to recover");
    const balance = round2(toNum(row.balance) - recover);
    await tx
      .update(staffAdvances)
      .set({
        recovered: String(round2(toNum(row.recovered) + recover)),
        balance: String(balance),
        status: balance <= 0 ? "closed" : "open",
        updatedAt: new Date(),
      })
      .where(eq(staffAdvances.id, advanceId));
  });
}

export async function addIncrement(
  gymId: string,
  input: {
    staffId: string;
    newSalary: number;
    effectiveDate: string;
    reason?: string;
    createdBy: string;
  }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [pay] = await tx
      .select({ monthlySalary: staffPayrollSettings.monthlySalary })
      .from(staffPayrollSettings)
      .where(eq(staffPayrollSettings.staffId, input.staffId))
      .limit(1);
    const oldSalary = toNum(pay?.monthlySalary);
    await tx.insert(staffIncrements).values({
      gymId,
      staffId: input.staffId,
      oldSalary: String(oldSalary),
      newSalary: String(input.newSalary),
      effectiveDate: input.effectiveDate,
      reason: input.reason || null,
      createdBy: input.createdBy,
    });
    if (pay) {
      await tx
        .update(staffPayrollSettings)
        .set({ monthlySalary: String(input.newSalary), updatedAt: new Date() })
        .where(eq(staffPayrollSettings.staffId, input.staffId));
    }
    const [srow] = await tx.select({ salaryJson: staff.salaryJson }).from(staff).where(eq(staff.id, input.staffId)).limit(1);
    const sj = srow?.salaryJson && typeof srow.salaryJson === "object" ? (srow.salaryJson as Record<string, unknown>) : {};
    await tx
      .update(staff)
      .set({ salaryJson: { ...sj, amount: input.newSalary }, updatedAt: new Date() })
      .where(eq(staff.id, input.staffId));
  });
}

export async function addStaffWarning(
  gymId: string,
  input: { staffId: string; note: string; severity?: string; createdBy: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.insert(staffWarnings).values({
      gymId,
      staffId: input.staffId,
      note: input.note.trim(),
      severity: input.severity || "warning",
      createdBy: input.createdBy,
    });
  });
}

export async function addStaffNote(
  gymId: string,
  input: { staffId: string; note: string; createdBy: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.insert(staffNotes).values({
      gymId,
      staffId: input.staffId,
      note: input.note.trim(),
      createdBy: input.createdBy,
    });
  });
}

export async function addStaffRating(
  gymId: string,
  input: { staffId: string; rating: number; comment?: string; memberId?: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.insert(staffRatings).values({
      gymId,
      staffId: input.staffId,
      rating: Math.min(5, Math.max(1, input.rating)),
      comment: input.comment || null,
      memberId: input.memberId || null,
    });
  });
}

/** Reassign every PT member / class / batch from one trainer to another. */
export async function reassignTrainer(
  gymId: string,
  fromStaffId: string,
  toStaffId: string
): Promise<number> {
  if (fromStaffId === toStaffId) throw new StaffHrError("Choose a different trainer");
  return withTenant(gymId, async (tx) => {
    const both = await tx
      .select({ id: staff.id })
      .from(staff)
      .where(and(eq(staff.gymId, gymId), inArray(staff.id, [fromStaffId, toStaffId])));
    if (both.length !== 2) throw new StaffHrError("Staff member not found");

    const packs = await tx
      .select({ id: ptPacks.id })
      .from(ptPacks)
      .innerJoin(members, eq(members.id, ptPacks.memberId))
      .where(and(eq(members.gymId, gymId), eq(ptPacks.trainerId, fromStaffId)));
    if (packs.length) {
      await tx
        .update(ptPacks)
        .set({ trainerId: toStaffId })
        .where(inArray(ptPacks.id, packs.map((p) => p.id)));
    }
    await tx
      .update(members)
      .set({ trainerId: toStaffId })
      .where(and(eq(members.gymId, gymId), eq(members.trainerId, fromStaffId)));
    await tx
      .update(batches)
      .set({ trainerId: toStaffId })
      .where(and(eq(batches.gymId, gymId), eq(batches.trainerId, fromStaffId)));
    await tx
      .update(gymClasses)
      .set({ trainerId: toStaffId })
      .where(and(eq(gymClasses.gymId, gymId), eq(gymClasses.trainerId, fromStaffId)));
    return packs.length;
  });
}

export async function addCommissionEntry(
  gymId: string,
  input: { staffId: string; source?: string; amount: number; month: string; notes?: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.insert(commissionEntries).values({
      gymId,
      staffId: input.staffId,
      source: input.source || "manual",
      amount: String(input.amount),
      month: input.month,
      notes: input.notes || null,
      status: "approved",
    });
  });
}

/* ------------------------------------------------------------------ */
/* Payroll run                                                         */
/* ------------------------------------------------------------------ */

export type PayrollRunResult = { month: string; staffCount: number; gross: number; net: number; skipped: number };

export async function runPayroll(
  gymId: string,
  month: string,
  actorUserId: string
): Promise<PayrollRunResult> {
  if (!isValidMonth(month)) throw new StaffHrError("Invalid payroll month");
  return withTenant(gymId, async (tx) => {
    let [run] = await tx
      .select()
      .from(salaryRuns)
      .where(and(eq(salaryRuns.gymId, gymId), eq(salaryRuns.month, month)))
      .limit(1);
    if (run?.status === "locked") throw new StaffHrError("This payroll month is locked");
    if (!run) {
      [run] = await tx
        .insert(salaryRuns)
        .values({ gymId, month, status: "draft", createdBy: actorUserId })
        .returning();
    }

    const base = await tx
      .select({
        id: staff.id,
        userId: staff.userId,
        name: users.name,
        weeklyOff: staff.weeklyOff,
        isActive: users.isActive,
        salaryJson: staff.salaryJson,
      })
      .from(staff)
      .innerJoin(users, eq(users.id, staff.userId))
      .where(and(eq(staff.gymId, gymId), isNull(staff.deletedAt)));

    const payRows = await tx
      .select()
      .from(staffPayrollSettings)
      .where(eq(staffPayrollSettings.gymId, gymId));
    const payById = new Map(payRows.map((p) => [p.staffId, p]));

    const bounds = istMonthBounds(month);
    const attRows = await tx
      .select({
        staffId: staffAttendance.staffId,
        workDate: staffAttendance.workDate,
        status: staffAttendance.status,
        inAt: staffAttendance.inAt,
        lateMinutes: staffAttendance.lateMinutes,
        overtimeMinutes: staffAttendance.overtimeMinutes,
      })
      .from(staffAttendance)
      .where(
        and(
          eq(staffAttendance.gymId, gymId),
          gte(staffAttendance.workDate, monthStart(month)),
          lte(staffAttendance.workDate, monthEnd(month))
        )
      );

    const leaveRows = await tx
      .select({
        staffId: leaveRequests.staffId,
        fromDate: leaveRequests.fromDate,
        toDate: leaveRequests.toDate,
        paid: leaveTypes.paid,
      })
      .from(leaveRequests)
      .innerJoin(leaveTypes, eq(leaveTypes.id, leaveRequests.typeId))
      .where(and(eq(leaveRequests.gymId, gymId), eq(leaveRequests.status, "approved")));

    const ptRows = await tx
      .select({
        trainerId: ptPacks.trainerId,
        sessions: sql<number>`count(*)::int`,
      })
      .from(ptSessions)
      .innerJoin(ptPacks, eq(ptPacks.id, ptSessions.ptPackId))
      .innerJoin(members, eq(members.id, ptPacks.memberId))
      .where(
        and(
          eq(members.gymId, gymId),
          eq(ptSessions.status, "done"),
          gte(ptSessions.startAt, bounds.start),
          lte(ptSessions.startAt, bounds.end)
        )
      )
      .groupBy(ptPacks.trainerId);
    const ptByStaff = new Map(ptRows.map((r) => [r.trainerId ?? "", toNum(r.sessions)]));

    const storeRows = await tx
      .select({
        userId: sales.createdBy,
        amount: sql<number>`coalesce(sum(${saleItems.commissionAmount} * greatest(0, 1 - (${saleItems.returnedQty} / nullif(${saleItems.qty}, 0)))), 0)::float8`,
      })
      .from(saleItems)
      .innerJoin(sales, eq(sales.id, saleItems.saleId))
      .where(
        and(
          eq(sales.gymId, gymId),
          gte(sales.createdAt, bounds.start),
          lte(sales.createdAt, bounds.end),
          sql`${sales.status}::text <> 'cancelled'`
        )
      )
      .groupBy(sales.createdBy);
    const idByUserId = new Map(base.map((b) => [b.userId, b.id]));
    const storeByStaff = new Map<string, number>();
    for (const s of storeRows) {
      const sid = s.userId ? idByUserId.get(s.userId) : undefined;
      if (sid) storeByStaff.set(sid, round2((storeByStaff.get(sid) ?? 0) + toNum(s.amount)));
    }

    const manualRows = await tx
      .select({
        staffId: commissionEntries.staffId,
        amount: sql<number>`coalesce(sum(${commissionEntries.amount}), 0)::float8`,
      })
      .from(commissionEntries)
      .where(
        and(
          eq(commissionEntries.gymId, gymId),
          eq(commissionEntries.month, month),
          sql`${commissionEntries.status} <> 'reversed'`
        )
      )
      .groupBy(commissionEntries.staffId);
    const manualByStaff = new Map(manualRows.map((r) => [r.staffId, toNum(r.amount)]));

    const advanceRows = await tx
      .select()
      .from(staffAdvances)
      .where(and(eq(staffAdvances.gymId, gymId), eq(staffAdvances.status, "open")));
    const advanceByStaff = new Map<string, { monthly: number; balance: number }>();
    for (const a of advanceRows) {
      const cur = advanceByStaff.get(a.staffId) ?? { monthly: 0, balance: 0 };
      cur.monthly = round2(cur.monthly + toNum(a.monthlyRecovery));
      cur.balance = round2(cur.balance + toNum(a.balance));
      advanceByStaff.set(a.staffId, cur);
    }

    const today = todayIST();
    const currentMonth = currentMonthIST();
    let count = 0;
    let skipped = 0;
    let totalGross = 0;
    let totalNet = 0;

    for (const b of base) {
      if (!b.isActive) continue;
      const pay = payById.get(b.id);
      const monthlySalary = pay ? toNum(pay.monthlySalary) : legacySalary(b.salaryJson);
      const offs = weeklyOffNumbers(b.weeklyOff);
      const workingDays = workingDaysInMonth(month, offs);

      const mine = attRows.filter((a) => a.staffId === b.id);
      const dates = new Set(mine.filter((a) => a.inAt && a.workDate).map((a) => a.workDate));
      let presentDays = 0;
      for (const d of dates) {
        const day = mine.filter((a) => a.workDate === d);
        presentDays += day.some((a) => a.status === "half_day") ? 0.5 : 1;
      }
      const lateMinutes = mine.reduce((sum, a) => sum + a.lateMinutes, 0);
      const overtimeHours = round2(mine.reduce((sum, a) => sum + a.overtimeMinutes, 0) / 60);

      const myLeaves = leaveRows.filter((l) => l.staffId === b.id);
      const paidLeaveDays = round2(
        myLeaves.filter((l) => l.paid).reduce((sum, l) => sum + overlapDaysWithinMonth(l.fromDate, l.toDate, month), 0)
      );
      const unpaidLeaveDays = round2(
        myLeaves.filter((l) => !l.paid).reduce((sum, l) => sum + overlapDaysWithinMonth(l.fromDate, l.toDate, month), 0)
      );

      // Absences only count for days already elapsed in the current month.
      let eligible = workingDays;
      if (month === currentMonth) {
        eligible = 0;
        const dayOfMonth = Number(today.slice(8, 10));
        for (let d = 1; d <= dayOfMonth; d++) {
          const wd = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, d)).getUTCDay();
          if (!offs.includes(wd)) eligible++;
        }
      }
      const absentDays = round2(Math.max(0, eligible - presentDays - paidLeaveDays - unpaidLeaveDays));

      const ptSessions = ptByStaff.get(b.id) ?? 0;
      const ptEarnings = round2(ptSessions * toNum(pay?.perSessionRate));
      const commission = round2((storeByStaff.get(b.id) ?? 0) + (manualByStaff.get(b.id) ?? 0));
      const adv = advanceByStaff.get(b.id);
      const advanceRecovery = round2(Math.min(adv?.monthly ?? 0, adv?.balance ?? 0));

      const calc = computePayslip({
        monthlySalary,
        workingDays,
        presentDays,
        paidLeaveDays,
        unpaidLeaveDays,
        absentDays,
        overtimeHours,
        overtimeRate: toNum(pay?.overtimeRate),
        perSessionEarnings: ptEarnings,
        commissionAmount: commission,
        bonus: 0,
        lateDeduction: round2((lateMinutes / 60) * toNum(pay?.lateDeductionPerHour)),
        advanceRecovery,
        otherDeduction: 0,
      });

      const [existing] = await tx
        .select({ id: payslips.id, status: payslips.status })
        .from(payslips)
        .where(and(eq(payslips.staffId, b.id), eq(payslips.month, month)))
        .limit(1);
      if (existing && ["locked", "paid", "partial"].includes(existing.status)) {
        skipped++;
        continue;
      }

      const values = {
        gymId,
        staffId: b.id,
        salaryRunId: run?.id ?? null,
        month,
        baseSalary: String(calc.baseSalary),
        perDaySalary: String(calc.perDaySalary),
        workingDays,
        presentDays: String(presentDays),
        paidLeaveDays: String(paidLeaveDays),
        unpaidLeaveDays: String(unpaidLeaveDays),
        absentDays: String(absentDays),
        overtimeHours: String(overtimeHours),
        overtimePay: String(calc.overtimePay),
        ptEarnings: String(ptEarnings),
        commissionAmount: String(commission),
        lateDeduction: String(round2((lateMinutes / 60) * toNum(pay?.lateDeductionPerHour))),
        absentDeduction: String(calc.absentDeduction),
        advanceRecovery: String(advanceRecovery),
        gross: String(calc.gross),
        deductions: String(calc.deductions),
        net: String(calc.net),
        updatedAt: new Date(),
      };

      if (existing) {
        await tx.update(payslips).set(values).where(eq(payslips.id, existing.id));
      } else {
        await tx.insert(payslips).values(values);
      }
      count++;
      totalGross += calc.gross;
      totalNet += calc.net;
    }

    const totals = {
      staffCount: count,
      gross: round2(totalGross),
      net: round2(totalNet),
      skipped,
    };
    await tx
      .update(salaryRuns)
      .set({ totalsJson: totals, updatedAt: new Date() })
      .where(eq(salaryRuns.id, run.id));

    return { month, ...totals };
  });
}

export async function lockPayroll(gymId: string, month: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [run] = await tx
      .select()
      .from(salaryRuns)
      .where(and(eq(salaryRuns.gymId, gymId), eq(salaryRuns.month, month)))
      .limit(1);
    if (!run) throw new StaffHrError("Run payroll first");
    if (run.status === "locked") throw new StaffHrError("Payroll is already locked");
    await tx
      .update(salaryRuns)
      .set({ status: "locked", lockedAt: new Date(), updatedAt: new Date() })
      .where(eq(salaryRuns.id, run.id));
    await tx
      .update(payslips)
      .set({ status: "locked", lockedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(payslips.gymId, gymId), eq(payslips.month, month), eq(payslips.status, "draft")));
  });
}

export async function recordSalaryPayment(
  gymId: string,
  input: {
    payslipId: string;
    amount: number;
    mode: string;
    reference?: string;
    proofUrl?: string;
    paidOn: string;
    paidBy: string;
  }
): Promise<{ staffId: string; amount: number }> {
  if (input.amount <= 0) throw new StaffHrError("Enter a payment amount");
  return withTenant(gymId, async (tx) => {
    const [slip] = await tx
      .select()
      .from(payslips)
      .where(and(eq(payslips.id, input.payslipId), eq(payslips.gymId, gymId)))
      .limit(1);
    if (!slip) throw new StaffHrError("Payslip not found");
    const due = round2(toNum(slip.net) - toNum(slip.paidAmount));
    if (due <= 0) throw new StaffHrError("This payslip is already fully paid");
    const amount = Math.min(input.amount, due);

    await tx.insert(salaryPayments).values({
      gymId,
      staffId: slip.staffId,
      payslipId: slip.id,
      amount: String(amount),
      mode: input.mode,
      reference: input.reference || null,
      proofUrl: input.proofUrl || null,
      paidOn: input.paidOn,
      paidBy: input.paidBy,
    });

    const paidAmount = round2(toNum(slip.paidAmount) + amount);
    await tx
      .update(payslips)
      .set({
        paidAmount: String(paidAmount),
        status: paidAmount >= toNum(slip.net) ? "paid" : "partial",
        updatedAt: new Date(),
      })
      .where(eq(payslips.id, slip.id));

    // Recover advances from this payout (oldest open advances first).
    // Prorate: sirf is payment ke hisse jitni recovery, aur payslip par
    // remaining kam karo - warna partial payments par wahi advance baar-baar
    // recover ho jaata hai.
    const recoveryPlanned = toNum(slip.advanceRecovery);
    const recoveryNow = round2(recoveryPlanned * (amount / due));
    let left = recoveryNow;
    if (left > 0) {
      const open = await tx
        .select()
        .from(staffAdvances)
        .where(and(eq(staffAdvances.gymId, gymId), eq(staffAdvances.staffId, slip.staffId), eq(staffAdvances.status, "open")))
        .orderBy(asc(staffAdvances.givenOn));
      for (const adv of open) {
        if (left <= 0) break;
        const take = Math.min(left, toNum(adv.balance));
        const balance = round2(toNum(adv.balance) - take);
        await tx
          .update(staffAdvances)
          .set({
            recovered: String(round2(toNum(adv.recovered) + take)),
            balance: String(balance),
            status: balance <= 0 ? "closed" : "open",
            updatedAt: new Date(),
          })
          .where(eq(staffAdvances.id, adv.id));
        left = round2(left - take);
      }
      const recovered = round2(recoveryNow - left);
      if (recovered > 0) {
        await tx
          .update(payslips)
          .set({ advanceRecovery: String(round2(recoveryPlanned - recovered)), updatedAt: new Date() })
          .where(eq(payslips.id, slip.id));
      }
    }
    return { staffId: slip.staffId, amount };
  });
}

export type StaffActivityFilter = {
  staffId?: string;
  action?: string;
  from?: string;
  to?: string;
  limit?: number;
};

export type PayslipPdfRecord = {
  id: string;
  userId: string;
  staffName: string;
  employeeId: string | null;
  role: string;
  month: string;
  status: string;
  baseSalary: number;
  perDaySalary: number;
  workingDays: number;
  presentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  overtimeHours: number;
  overtimePay: number;
  ptEarnings: number;
  commissionAmount: number;
  bonus: number;
  lateDeduction: number;
  absentDeduction: number;
  advanceRecovery: number;
  otherDeduction: number;
  gross: number;
  deductions: number;
  net: number;
  paidAmount: number;
};

/** Payslip + employee identity for the PDF route (access checked by caller). */
export async function getPayslipForPdf(
  gymId: string,
  payslipId: string
): Promise<PayslipPdfRecord | null> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({
        p: payslips,
        staffName: users.name,
        employeeId: staff.employeeId,
        preset: staff.presetRole,
        userId: users.id,
      })
      .from(payslips)
      .innerJoin(staff, eq(staff.id, payslips.staffId))
      .innerJoin(users, eq(users.id, staff.userId))
      .where(and(eq(payslips.id, payslipId), eq(payslips.gymId, gymId)))
      .limit(1);
    if (!row) return null;
    const p = row.p;
    return {
      id: p.id,
      userId: row.userId,
      staffName: row.staffName,
      employeeId: row.employeeId,
      role: row.preset,
      month: p.month,
      status: p.status,
      baseSalary: toNum(p.baseSalary),
      perDaySalary: toNum(p.perDaySalary),
      workingDays: p.workingDays,
      presentDays: toNum(p.presentDays),
      paidLeaveDays: toNum(p.paidLeaveDays),
      unpaidLeaveDays: toNum(p.unpaidLeaveDays),
      absentDays: toNum(p.absentDays),
      overtimeHours: toNum(p.overtimeHours),
      overtimePay: toNum(p.overtimePay),
      ptEarnings: toNum(p.ptEarnings),
      commissionAmount: toNum(p.commissionAmount),
      bonus: toNum(p.bonus),
      lateDeduction: toNum(p.lateDeduction),
      absentDeduction: toNum(p.absentDeduction),
      advanceRecovery: toNum(p.advanceRecovery),
      otherDeduction: toNum(p.otherDeduction),
      gross: toNum(p.gross),
      deductions: toNum(p.deductions),
      net: toNum(p.net),
      paidAmount: toNum(p.paidAmount),
    };
  });
}

export async function listStaffActivity(
  gymId: string,
  filter: StaffActivityFilter = {}
): Promise<ActivityRow[]> {
  return withTenant(gymId, async (tx) => {
    const conds = [eq(auditLogs.gymId, gymId)];
    if (filter.staffId) {
      const [srow] = await tx
        .select({ userId: staff.userId })
        .from(staff)
        .where(and(eq(staff.id, filter.staffId), eq(staff.gymId, gymId)))
        .limit(1);
      if (srow) {
        conds.push(
          or(eq(auditLogs.actorId, srow.userId), eq(auditLogs.entityId, filter.staffId))!
        );
      }
    }
    if (filter.action) conds.push(sql`${auditLogs.action} ilike ${"%" + filter.action + "%"}`);
    if (filter.from) conds.push(gte(auditLogs.at, new Date(`${filter.from}T00:00:00+05:30`)));
    if (filter.to) conds.push(lte(auditLogs.at, new Date(`${filter.to}T23:59:59+05:30`)));
    const rows = await tx
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entity: auditLogs.entity,
        entityId: auditLogs.entityId,
        actorName: users.name,
        at: auditLogs.at,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.actorId))
      .where(and(...conds))
      .orderBy(desc(auditLogs.at))
      .limit(Math.min(200, filter.limit ?? 60));
    return rows.map((r) => ({ ...r, at: r.at.toISOString() }));
  });
}
