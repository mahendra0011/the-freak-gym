/**
 * Pure payroll math for staff salaries.
 *
 * Net salary = Base salary
 *            + Overtime pay
 *            + PT / session earnings
 *            + Commission (PT + product sales)
 *            + Bonus / incentive
 *            - Late / absent deductions
 *            - Advance recovery
 *            - Other deductions
 *
 * Approved paid leave and weekly offs never reduce the salary. Unpaid leave
 * and unexcused absences are deducted at the per-day rate.
 */

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toNum(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export type PayslipInput = {
  monthlySalary: number;
  /** Days in the payroll month that are payable (usually total days - weekly offs). */
  workingDays: number;
  /** Days actually worked (half day = 0.5). */
  presentDays: number;
  /** Approved paid leave days. */
  paidLeaveDays: number;
  /** Approved unpaid leave days. */
  unpaidLeaveDays: number;
  /** Unexcused absences. */
  absentDays: number;
  overtimeHours: number;
  overtimeRate: number;
  /** Per-session / PT earnings for the month. */
  perSessionEarnings: number;
  commissionAmount: number;
  bonus: number;
  lateDeduction: number;
  advanceRecovery: number;
  otherDeduction: number;
};

export type PayslipResult = {
  perDaySalary: number;
  baseSalary: number;
  payableDays: number;
  absentDeduction: number;
  overtimePay: number;
  gross: number;
  deductions: number;
  net: number;
};

export function computePayslip(input: PayslipInput): PayslipResult {
  const monthlySalary = Math.max(0, toNum(input.monthlySalary));
  const workingDays = Math.max(0, toNum(input.workingDays));
  const perDaySalary = workingDays > 0 ? round2(monthlySalary / workingDays) : 0;

  // Paid leave and weekly offs are already excluded from workingDays, so they
  // are not deducted. Half-days count as half an absence already in absentDays.
  const lostDays =
    Math.max(0, toNum(input.absentDays)) + Math.max(0, toNum(input.unpaidLeaveDays));
  const absentDeduction = round2(perDaySalary * lostDays);

  const overtimePay = round2(
    Math.max(0, toNum(input.overtimeHours)) * Math.max(0, toNum(input.overtimeRate))
  );

  const gross = round2(
    monthlySalary +
      overtimePay +
      Math.max(0, toNum(input.perSessionEarnings)) +
      Math.max(0, toNum(input.commissionAmount)) +
      Math.max(0, toNum(input.bonus))
  );

  const deductions = round2(
    Math.max(0, toNum(input.lateDeduction)) +
      absentDeduction +
      Math.max(0, toNum(input.advanceRecovery)) +
      Math.max(0, toNum(input.otherDeduction))
  );

  return {
    perDaySalary,
    baseSalary: monthlySalary,
    payableDays: round2(
      Math.max(0, toNum(input.presentDays)) +
        Math.max(0, toNum(input.paidLeaveDays))
    ),
    absentDeduction,
    overtimePay,
    gross,
    deductions,
    net: Math.max(0, round2(gross - deductions)),
  };
}

/** Inclusive leave days between two ISO dates (YYYY-MM-DD). */
export function leaveDaysBetween(fromDate: string, toDate: string): number {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return 0;
  return Math.floor((to - from) / 86_400_000) + 1;
}

/** Hours between two ISO timestamps, clamped at 0, 2-decimal. */
export function hoursBetween(inAt: string, outAt: string): number {
  const a = Date.parse(inAt);
  const b = Date.parse(outAt);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.round(((b - a) / 3_600_000) * 100) / 100;
}

/** Payable days in a YYYY-MM month: all days minus the given weekly-off weekdays. */
export function workingDaysInMonth(month: string, weeklyOffDays: number[] = [0]): number {
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return 0;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let off = 0;
  for (let d = 1; d <= days; d++) {
    if (weeklyOffDays.includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay())) off++;
  }
  return days - off;
}
