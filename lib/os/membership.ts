/**
 * FREAK OS · Membership domain rules (pure functions, no DB)
 *
 * Covers M4 (status engine), M9 (freeze / upgrade), B9 (dues aging),
 * B12 (renewal) and B15 (pro-rata / backdated) from the plan.
 * Dates are ISO strings ("YYYY-MM-DD"); all business logic is IST.
 */

export type MemberStatus =
  | "trial"
  | "active"
  | "expiring_soon"
  | "expired"
  | "frozen"
  | "inactive"
  | "blocked"
  | "cancelled";

export const EXPIRING_SOON_DAYS = 7;

/* ------------------------------------------------------------------ */
/* IST-safe date helpers                                               */
/* ------------------------------------------------------------------ */

export function todayIST(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function toUTC(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, (m ?? 1) - 1, d ?? 1);
}

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((toUTC(toISO) - toUTC(fromISO)) / 86_400_000);
}

export function addDays(iso: string, days: number): string {
  const date = new Date(toUTC(iso) + days * 86_400_000);
  return date.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* M4 · Status engine                                                  */
/* ------------------------------------------------------------------ */

const MANUAL_STATUSES: readonly MemberStatus[] = [
  "trial",
  "frozen",
  "blocked",
  "cancelled",
  "inactive",
];

/**
 * Manual states (blocked, cancelled, frozen...) always win.
 * Otherwise the subscription end date decides: expired / expiring soon / active.
 */
export function deriveMemberStatus(input: {
  storedStatus: MemberStatus;
  subscriptionEnd?: string | null;
  today?: string;
}): MemberStatus {
  const { storedStatus, subscriptionEnd, today = todayIST() } = input;

  if (MANUAL_STATUSES.includes(storedStatus)) return storedStatus;
  if (!subscriptionEnd) return storedStatus;

  const daysLeft = daysBetween(today, subscriptionEnd);
  if (daysLeft < 0) return "expired";
  if (daysLeft <= EXPIRING_SOON_DAYS) return "expiring_soon";
  return "active";
}

export function daysLeft(endISO: string, today: string = todayIST()): number {
  return daysBetween(today, endISO);
}

export function isPlanActive(endISO: string, today: string = todayIST()): boolean {
  return daysLeft(endISO, today) >= 0;
}

/* ------------------------------------------------------------------ */
/* M9 · Freeze                                                         */
/* ------------------------------------------------------------------ */

export function freezeDaysUsed(freezes: { from: string; to: string }[]): number {
  return freezes.reduce((sum, f) => sum + Math.max(0, daysBetween(f.from, f.to) + 1), 0);
}

export function freezeDaysRemaining(allowed: number, used: number): number {
  return Math.max(0, allowed - used);
}

/** Expiry moves forward by the frozen days. */
export function extendForFreeze(endISO: string, frozenDays: number): string {
  return addDays(endISO, frozenDays);
}

/* ------------------------------------------------------------------ */
/* B15 · Pro-rata & upgrade                                            */
/* ------------------------------------------------------------------ */

export function dailyRate(price: number, planDays: number): number {
  return planDays <= 0 ? 0 : price / planDays;
}

export function proRataValue(price: number, planDays: number, remainingDays: number): number {
  return round2(dailyRate(price, planDays) * Math.max(0, remainingDays));
}

/** Positive => member pays the difference, negative => credit. */
export function upgradeDifference(input: {
  oldPrice: number;
  oldPlanDays: number;
  newPrice: number;
  newPlanDays: number;
  remainingDays: number;
}): number {
  return round2(
    proRataValue(input.newPrice, input.newPlanDays, input.remainingDays) -
      proRataValue(input.oldPrice, input.oldPlanDays, input.remainingDays)
  );
}

/* ------------------------------------------------------------------ */
/* B12 · Renewal                                                       */
/* ------------------------------------------------------------------ */

export type RenewalMode = "continue" | "today";

/**
 * continue: new plan starts the day after the old one ends (gap-free).
 * today:    starts today (used when the plan already expired).
 */
export function renewalStartDate(
  oldEnd: string | null,
  today: string = todayIST(),
  mode: RenewalMode = "continue"
): string {
  if (!oldEnd) return today;
  if (mode === "today") return today;
  const next = addDays(oldEnd, 1);
  return next < today ? today : next;
}

export function earlyRenewalBonusDays(
  oldEnd: string | null,
  bonusDays: number,
  today: string = todayIST()
): number {
  if (!oldEnd || bonusDays <= 0) return 0;
  return daysLeft(oldEnd, today) > 0 ? bonusDays : 0;
}

/* ------------------------------------------------------------------ */
/* B9 · Dues aging                                                     */
/* ------------------------------------------------------------------ */

export type AgingBucket = "0-7" | "8-15" | "16-30" | "30+";

export function duesAgingBucket(daysOverdue: number): AgingBucket {
  if (daysOverdue <= 7) return "0-7";
  if (daysOverdue <= 15) return "8-15";
  if (daysOverdue <= 30) return "16-30";
  return "30+";
}

export function daysOverdue(dueISO: string, today: string = todayIST()): number {
  return Math.max(0, daysBetween(dueISO, today));
}

/* ------------------------------------------------------------------ */

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
