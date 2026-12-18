import { cache } from "react";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { attendance, batches, members, users } from "@/lib/db/schema";
import { addDays, todayIST } from "./membership";

export class AttendanceError extends Error {}

export type AttendanceRow = {
  id: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  phone: string | null;
  photoUrl?: string | null;
  batchName?: string | null;
  checkIn: string;
  checkOut: string | null;
  method: string;
};

export type AttendancePeriod = "today" | "yesterday" | "7d" | "month" | "custom";

export type AttendanceFilter = {
  period?: AttendancePeriod;
  from?: string;
  to?: string;
  method?: string;
  state?: "all" | "inside" | "out";
  batchId?: string;
  q?: string;
  absentDays?: number;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_ATT_METHODS = new Set(["qr", "gateqr", "manual", "face", "fingerprint", "card", "pin", "geo"]);

export function resolveAttendanceWindow(filter: AttendanceFilter = {}): {
  period: AttendancePeriod;
  from: string;
  to: string;
  label: string;
} {
  const today = todayIST();
  const period: AttendancePeriod = filter.period ?? "today";
  if (period === "custom" && filter.from && filter.to && DATE_RE.test(filter.from) && DATE_RE.test(filter.to)) {
    const from = filter.from <= filter.to ? filter.from : filter.to;
    const to = filter.from <= filter.to ? filter.to : filter.from;
    return { period: "custom", from, to, label: `${from} to ${to}` };
  }
  if (period === "yesterday") {
    const y = addDays(today, -1);
    return { period, from: y, to: y, label: "Yesterday" };
  }
  if (period === "7d") {
    return { period, from: addDays(today, -6), to: today, label: "Last 7 days" };
  }
  if (period === "month") {
    return { period, from: `${today.slice(0, 7)}-01`, to: today, label: "This month" };
  }
  return { period: "today", from: today, to: today, label: "Today" };
}

export type MemberOption = {
  id: string;
  name: string;
  phone: string | null;
  memberCode: string;
};

export type AbsentRow = {
  id: string;
  name: string;
  phone: string | null;
  memberCode: string;
  lastCheckIn: string | null;
  daysSince: number | null;
};

function startOfTodayIST(): Date {
  return new Date(`${todayIST()}T00:00:00+05:30`);
}

export async function listTodayAttendance(gymId: string): Promise<AttendanceRow[]> {
  return listFilteredAttendance(gymId, { period: "today" });
}

export async function listFilteredAttendance(
  gymId: string,
  filter: AttendanceFilter = {}
): Promise<AttendanceRow[]> {
  const win = resolveAttendanceWindow(filter);
  const fromDate = new Date(`${win.from}T00:00:00+05:30`);
  const toDate = new Date(`${win.to}T23:59:59+05:30`);
  const methodFilter =
    filter.method && VALID_ATT_METHODS.has(filter.method.toLowerCase())
      ? filter.method.toLowerCase()
      : null;
  const batchFilter =
    filter.batchId && UUID_RE.test(filter.batchId) ? filter.batchId : null;
  const q = filter.q?.trim().toLowerCase() ?? "";

  return withTenant(gymId, async (tx) => {
    const conds = [
      gte(attendance.checkIn, fromDate),
      lte(attendance.checkIn, toDate),
    ];
    if (methodFilter) conds.push(eq(attendance.method, methodFilter as AttendanceMethod));
    if (filter.state === "inside") conds.push(sql`${attendance.checkOut} is null`);
    if (filter.state === "out") conds.push(sql`${attendance.checkOut} is not null`);
    if (batchFilter) conds.push(eq(members.batchId, batchFilter));

    const rows = await tx
      .select({
        id: attendance.id,
        memberId: attendance.memberId,
        memberName: users.name,
        memberCode: members.memberCode,
        phone: users.phone,
        photoUrl: users.photoUrl,
        batchName: batches.name,
        checkIn: attendance.checkIn,
        checkOut: attendance.checkOut,
        method: attendance.method,
      })
      .from(attendance)
      .innerJoin(members, eq(members.id, attendance.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .leftJoin(batches, eq(batches.id, members.batchId))
      .where(and(...conds))
      .orderBy(desc(attendance.checkIn))
      .limit(200);

    return rows
      .filter(
        (r) =>
          !q ||
          r.memberName.toLowerCase().includes(q) ||
          r.memberCode.toLowerCase().includes(q) ||
          (r.phone ?? "").includes(q)
      )
      .map((r) => ({
        ...r,
        checkIn: r.checkIn.toISOString(),
        checkOut: r.checkOut ? r.checkOut.toISOString() : null,
      }));
  });
}

export async function bulkCheckOutInside(gymId: string): Promise<number> {
  return withTenant(gymId, async (tx) => {
    const start = startOfTodayIST();
    const updated = await tx
      .update(attendance)
      .set({ checkOut: new Date() })
      .where(and(gte(attendance.checkIn, start), sql`${attendance.checkOut} is null`))
      .returning({ id: attendance.id });
    return updated.length;
  });
}

export async function attendanceSummary(gymId: string) {
  return withTenant(gymId, async (tx) => {
    const start = startOfTodayIST();

    const [[todayRow], [insideRow]] = await Promise.all([
      tx
        .select({ c: sql<number>`count(*)::int` })
        .from(attendance)
        .where(gte(attendance.checkIn, start)),
      tx
        .select({ c: sql<number>`count(*)::int` })
        .from(attendance)
        .where(and(gte(attendance.checkIn, start), sql`${attendance.checkOut} is null`)),
    ]);

    return { today: todayRow?.c ?? 0, inside: insideRow?.c ?? 0 };
  });
}

export async function listMemberOptions(gymId: string): Promise<MemberOption[]> {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: members.id,
        name: users.name,
        phone: users.phone,
        memberCode: members.memberCode,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(sql`${members.status} not in ('blocked', 'cancelled')`)
      .orderBy(users.name)
      .limit(200);
  });
}

export const listAbsentMembers = cache(async function listAbsentMembers(
  gymId: string,
  minDays = 7
): Promise<AbsentRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: members.id,
        name: users.name,
        phone: users.phone,
        memberCode: members.memberCode,
        lastCheckIn: sql<
          string | null
        >`(select to_char(max(a.check_in) at time zone 'Asia/Kolkata', 'YYYY-MM-DD') from attendance a where a.member_id = ${members.id})`,
        daysSince: sql<
          number | null
        >`(select floor(extract(epoch from (now() - max(a.check_in))) / 86400)::int from attendance a where a.member_id = ${members.id})`,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.status, "active"));

    return rows.filter((r) => r.daysSince === null || r.daysSince >= minDays);
  });
});

export type AttendanceMethod = "qr" | "face" | "fingerprint" | "manual" | "geo" | "card" | "pin" | "gateqr";

export async function checkInMember(
  gymId: string,
  memberId: string,
  staffId: string | null,
  method: AttendanceMethod = "manual",
  opts?: { duplicateMinutes?: number }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [member] = await tx
      .select({
        id: members.id,
        status: members.status,
        source: members.source,
        deletedAt: members.deletedAt,
        planEnd: sql<string | null>`(select to_char(max(s.end), 'YYYY-MM-DD') from subscriptions s where s.member_id = ${members.id} and s.status in ('active','frozen'))`,
      })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1)
      // Row lock serializes concurrent check-ins for this member so the
      // open-session/duplicate guard below cannot be raced.
      .for("update");
    if (!member) throw new AttendanceError("Member not found");
    if (member.deletedAt) throw new AttendanceError("Member is deleted");
    if (member.status === "trial" && member.source === "self-signup") {
      throw new AttendanceError("Membership awaiting owner approval — entry not allowed yet");
    }
    if (member.status === "blocked") throw new AttendanceError("Member is blocked — entry not allowed");
    if (member.status === "cancelled") throw new AttendanceError("Membership is cancelled");
    if (member.status !== "frozen" && member.planEnd && member.planEnd < todayIST()) {
      throw new AttendanceError("Plan expired — please renew first");
    }

    const [open] = await tx
      .select({ id: attendance.id, checkIn: attendance.checkIn })
      .from(attendance)
      .where(and(eq(attendance.memberId, memberId), sql`${attendance.checkOut} is null`))
      .orderBy(desc(attendance.checkIn))
      .limit(1);

    if (open) {
      const dupMs = Math.max(0, Math.round(opts?.duplicateMinutes ?? 2)) * 60 * 1000;
      if (dupMs > 0 && Date.now() - open.checkIn.getTime() < dupMs) {
        throw new AttendanceError(
          `Member checked in less than ${Math.max(1, Math.round(dupMs / 60_000))} minute(s) ago`
        );
      }
      // An open session from today means the member is already inside —
      // re-presenting a QR/PIN must not mint another counted visit. Only a
      // genuinely stale session (previous day, forgotten checkout) auto-closes.
      const STALE_MS = 12 * 60 * 60 * 1000;
      if (Date.now() - open.checkIn.getTime() < STALE_MS) {
        throw new AttendanceError("Member is already checked in");
      }
      await tx.update(attendance).set({ checkOut: new Date() }).where(eq(attendance.id, open.id));
    }

    const [row] = await tx
      .insert(attendance)
      .values({
        memberId,
        checkIn: new Date(),
        method,
        verifiedBy: staffId,
      })
      .returning({ id: attendance.id });

    return { id: row.id };
  });
}

export async function checkOutMember(
  gymId: string,
  attendanceId: string
): Promise<{ ok: true }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .update(attendance)
      .set({ checkOut: new Date() })
      .where(and(eq(attendance.id, attendanceId), sql`${attendance.checkOut} is null`))
      .returning({ id: attendance.id });

    if (!row) throw new AttendanceError("Check-in not found or already checked out");
    return { ok: true as const };
  });
}

/* ------------------------------------------------------------------ */
/* Gate screen (A2/A5): member status for entry decision               */
/* ------------------------------------------------------------------ */

export type GateMemberInfo = {
  id: string;
  name: string;
  memberCode: string;
  phone: string | null;
  photoUrl: string | null;
  status: string;
  source: string | null;
  planEnd: string | null;
  duesPending: number;
};

export async function getGateMemberInfo(
  gymId: string,
  memberId: string
): Promise<GateMemberInfo | null> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({
        id: members.id,
        name: users.name,
        memberCode: members.memberCode,
        phone: users.phone,
        photoUrl: users.photoUrl,
        status: members.status,
        source: members.source,
        planEnd: sql<
          string | null
        >`(select to_char(max(s.end), 'YYYY-MM-DD') from subscriptions s where s.member_id = ${members.id} and s.status in ('active','frozen'))`,
        duesPending: sql<number>`coalesce((select sum(inv.total - coalesce(pay.paid, 0)) from invoices inv left join (select invoice_id, sum(amount) as paid from payments where status in ('paid','refunded') group by invoice_id) pay on pay.invoice_id = inv.id where inv.member_id = ${members.id} and inv.gym_id = ${gymId} and inv.status in ('issued','partially_paid')), 0)::float8`,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.id, memberId))
      .limit(1);

    if (!row) return null;
    return { ...row, duesPending: Number(row.duesPending ?? 0) };
  });
}

/* ------------------------------------------------------------------ */
/* Biometric/device push (A3): identify by code/phone, in/out by member */
/* ------------------------------------------------------------------ */

export async function findMemberIdByCodeOrPhone(
  gymId: string,
  identifier: string
): Promise<string | null> {
  const ident = identifier.trim();
  if (!ident) return null;
  const phoneTail = ident.replace(/\D/g, "").slice(-10);
  return withTenant(gymId, async (tx) => {
    const [byCode] = await tx
      .select({ id: members.id })
      .from(members)
      .where(sql`lower(${members.memberCode}) = lower(${ident})`)
      .limit(1);
    if (byCode) return byCode.id;
    if (phoneTail.length === 10) {
      const [byPhone] = await tx
        .select({ id: members.id })
        .from(members)
        .innerJoin(users, eq(users.id, members.userId))
        .where(sql`right(regexp_replace(coalesce(${users.phone}, ''), '\\D', '', 'g'), 10) = ${phoneTail}`)
        .limit(1);
      if (byPhone) return byPhone.id;
    }
    return null;
  });
}

/** RFID/NFC card check-in: resolve member by card number (gym-scoped). */
export async function findMemberIdByCard(
  gymId: string,
  cardNumber: string
): Promise<string | null> {
  const card = cardNumber.trim();
  if (!card) return null;
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.gymId, gymId), eq(members.cardNumber, card), sql`${members.deletedAt} is null`))
      .limit(1);
    return row?.id ?? null;
  });
}

/**
 * PIN check-in verification by member code.
 * Wrong PINs increment a counter; at `maxAttempts` the PIN locks for
 * 15 minutes. A correct PIN resets the counter. Hashes use scrypt
 * (lib/auth/password) — the plain PIN is never stored.
 */
export async function verifyMemberPin(
  gymId: string,
  memberCode: string,
  pin: string,
  opts: { maxAttempts: number }
): Promise<{ ok: true; memberId: string } | { ok: false; error: string }> {
  const code = memberCode.trim();
  if (!code || !pin.trim()) return { ok: false, error: "Enter member ID and PIN" };

  const found = await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({
        id: members.id,
        pinHash: members.pinHash,
        attempts: members.pinFailedAttempts,
        lockedUntil: members.pinLockedUntil,
        deletedAt: members.deletedAt,
      })
      .from(members)
      .where(sql`lower(${members.memberCode}) = lower(${code})`)
      .limit(1);
    return row ?? null;
  });
  if (!found || found.deletedAt) return { ok: false, error: "Member not found" };
  if (!found.pinHash) return { ok: false, error: "PIN is not set for this member. Ask reception to set one." };

  const now = new Date();
  if (found.lockedUntil && found.lockedUntil > now) {
    const mins = Math.max(1, Math.ceil((found.lockedUntil.getTime() - now.getTime()) / 60000));
    return { ok: false, error: `PIN locked — too many wrong attempts. Try again in ${mins} minute(s).` };
  }

  const { verifyPassword } = await import("@/lib/auth/password");
  const correct = await verifyPassword(pin.trim(), found.pinHash);

  if (!correct) {
    const attempts = (found.attempts ?? 0) + 1;
    const locked = attempts >= opts.maxAttempts;
    await withTenant(gymId, async (tx) => {
      await tx
        .update(members)
        .set({
          pinFailedAttempts: locked ? 0 : attempts,
          pinLockedUntil: locked ? new Date(now.getTime() + 15 * 60 * 1000) : found.lockedUntil,
          updatedAt: now,
        })
        .where(eq(members.id, found.id));
    });
    return {
      ok: false,
      error: locked
        ? "Wrong PIN — too many attempts. PIN locked for 15 minutes."
        : `Wrong PIN. ${Math.max(0, opts.maxAttempts - attempts)} attempt(s) left.`,
    };
  }

  await withTenant(gymId, async (tx) => {
    await tx
      .update(members)
      .set({ pinFailedAttempts: 0, pinLockedUntil: null, updatedAt: now })
      .where(eq(members.id, found.id));
  });
  return { ok: true, memberId: found.id };
}

export async function checkoutByMember(
  gymId: string,
  memberId: string
): Promise<{ ok: true }> {
  return withTenant(gymId, async (tx) => {
    const [open] = await tx
      .select({ id: attendance.id })
      .from(attendance)
      .where(and(eq(attendance.memberId, memberId), sql`${attendance.checkOut} is null`))
      .orderBy(desc(attendance.checkIn))
      .limit(1);
    if (!open) throw new AttendanceError("No open check-in found for this member");
    await tx.update(attendance).set({ checkOut: new Date() }).where(eq(attendance.id, open.id));
    return { ok: true as const };
  });
}

export type CalendarCheckinRow = {
  id: string;
  date: string; // YYYY-MM-DD in IST
  memberId: string;
  memberName: string;
  memberCode: string;
  checkIn: string;
  method: string;
};

export async function listCalendarAttendance(
  gymId: string,
  monthKey: string
): Promise<CalendarCheckinRow[]> {
  const safeMonth = /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : todayIST().slice(0, 7);
  const [yStr, mStr] = safeMonth.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(y, m, 0).getDate();
  const fromDate = new Date(`${safeMonth}-01T00:00:00+05:30`);
  const toDate = new Date(`${safeMonth}-${String(lastDay).padStart(2, "0")}T23:59:59+05:30`);

  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: attendance.id,
        memberId: attendance.memberId,
        memberName: users.name,
        memberCode: members.memberCode,
        checkIn: attendance.checkIn,
        method: attendance.method,
      })
      .from(attendance)
      .innerJoin(members, eq(attendance.memberId, members.id))
      .innerJoin(users, eq(members.userId, users.id))
      .where(and(gte(attendance.checkIn, fromDate), lte(attendance.checkIn, toDate)))
      .orderBy(desc(attendance.checkIn));

    return rows.map((r) => {
      const ist = new Date(r.checkIn.getTime() + 330 * 60 * 1000);
      const date = ist.toISOString().slice(0, 10);
      return {
        id: r.id,
        date,
        memberId: r.memberId,
        memberName: r.memberName,
        memberCode: r.memberCode,
        checkIn: r.checkIn.toISOString(),
        method: r.method,
      };
    });
  });
}
