import { and, desc, eq, gte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { attendance, members, users } from "@/lib/db/schema";
import { todayIST } from "./membership";

export class AttendanceError extends Error {}

export type AttendanceRow = {
  id: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  phone: string | null;
  checkIn: string;
  checkOut: string | null;
  method: string;
};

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
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: attendance.id,
        memberId: attendance.memberId,
        memberName: users.name,
        memberCode: members.memberCode,
        phone: users.phone,
        checkIn: attendance.checkIn,
        checkOut: attendance.checkOut,
        method: attendance.method,
      })
      .from(attendance)
      .innerJoin(members, eq(members.id, attendance.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .where(gte(attendance.checkIn, startOfTodayIST()))
      .orderBy(desc(attendance.checkIn));

    return rows.map((r) => ({
      ...r,
      checkIn: r.checkIn.toISOString(),
      checkOut: r.checkOut ? r.checkOut.toISOString() : null,
    }));
  });
}

export async function attendanceSummary(gymId: string) {
  return withTenant(gymId, async (tx) => {
    const start = startOfTodayIST();

    const [todayRow] = await tx
      .select({ c: sql<number>`count(*)::int` })
      .from(attendance)
      .where(gte(attendance.checkIn, start));

    const [insideRow] = await tx
      .select({ c: sql<number>`count(*)::int` })
      .from(attendance)
      .where(and(gte(attendance.checkIn, start), sql`${attendance.checkOut} is null`));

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

export async function listAbsentMembers(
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
}

export async function checkInMember(
  gymId: string,
  memberId: string,
  staffId: string | null,
  method: "qr" | "face" | "fingerprint" | "manual" | "geo" = "manual"
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [member] = await tx
      .select({
        id: members.id,
        status: members.status,
        deletedAt: members.deletedAt,
        planEnd: sql<string | null>`(select to_char(max(s.end), 'YYYY-MM-DD') from subscriptions s where s.member_id = ${members.id} and s.status in ('active','frozen'))`,
      })
      .from(members)
      .where(eq(members.id, memberId))
      .limit(1);
    if (!member) throw new AttendanceError("Member not found");
    if (member.deletedAt) throw new AttendanceError("Member is deleted");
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
      if (Date.now() - open.checkIn.getTime() < 2 * 60 * 1000) {
        throw new AttendanceError("Member checked in less than 2 minutes ago");
      }
      // auto-close the stale open session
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
        duesPending: sql<number>`coalesce((select sum(inv.total - coalesce(pay.paid, 0)) from invoices inv left join (select invoice_id, sum(amount) as paid from payments where status = 'paid' group by invoice_id) pay on pay.invoice_id = inv.id where inv.member_id = ${members.id} and inv.status in ('issued','partially_paid')), 0)::float8`,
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
