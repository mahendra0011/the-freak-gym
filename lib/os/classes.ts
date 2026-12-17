import { and, asc, desc, eq, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  ptSessions,
  ptPacks,
  classBookings,
  gymClasses,
  members,
  staff,
  users,
} from "@/lib/db/schema";
import { todayIST } from "./membership";

export type ClassRow = {
  id: string;
  title: string;
  trainerName: string | null;
  room: string | null;
  days: string;
  time: string;
  capacity: number;
  level: string;
  bookedToday: number;
};

export type PtPackRow = {
  id: string;
  memberName: string;
  trainerName: string | null;
  total: number;
  used: number;
  balance: number;
  expiry: string | null;
};

export class ClassError extends Error {}

/** Does a class scheduled as e.g. "Mon,Wed,Fri" or "Mon-Fri" run on dateISO (YYYY-MM-DD)? Free-text schedules ("Daily") run every day. */
export function classRunsOn(daysRaw: string, dateISO: string): boolean {
  const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const range = daysRaw.match(/(mon|tue|wed|thu|fri|sat|sun)\s*[-–—]\s*(mon|tue|wed|thu|fri|sat|sun)/i);
  const weekday = new Date(`${dateISO}T12:00:00Z`).getUTCDay();
  if (range) {
    const a = dayNames.indexOf(range[1].toLowerCase());
    const b = dayNames.indexOf(range[2].toLowerCase());
    return a <= b ? weekday >= a && weekday <= b : weekday >= a || weekday <= b;
  }
  const tokens: string[] = daysRaw.toLowerCase().match(/mon|tue|wed|thu|fri|sat|sun/g) ?? [];
  if (tokens.length === 0) return true;
  return tokens.includes(dayNames[weekday]);
}

export async function listClasses(gymId: string): Promise<ClassRow[]> {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    const rows = await tx
      .select({
        id: gymClasses.id,
        title: gymClasses.title,
        trainerName: users.name,
        room: gymClasses.room,
        days: gymClasses.days,
        time: gymClasses.time,
        capacity: gymClasses.capacity,
        level: gymClasses.level,
        bookedToday: sql<number>`(
          select count(*)::int from class_bookings b
          where b.class_id = ${gymClasses.id}
            and b.date = ${today}
            and b.status in ('booked','waitlist')
        )`,
      })
      .from(gymClasses)
      .leftJoin(staff, eq(staff.id, gymClasses.trainerId))
      .leftJoin(users, eq(users.id, staff.userId))
      .where(eq(gymClasses.gymId, gymId))
      .orderBy(asc(gymClasses.time));

    return rows;
  });
}

export async function createClass(
  gymId: string,
  input: {
    title: string;
    days: string;
    time: string;
    capacity: number;
    room?: string;
    level?: string;
  }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(gymClasses)
      .values({
        gymId,
        title: input.title.trim(),
        days: input.days.trim(),
        time: input.time.trim(),
        capacity: input.capacity,
        room: input.room || null,
        level: input.level || "all",
      })
      .returning({ id: gymClasses.id });
    return { id: row.id };
  });
}

export async function bookClass(
  gymId: string,
  classId: string,
  memberId: string,
  date: string
): Promise<{ status: string }> {
  return withTenant(gymId, async (tx) => {
    const [cls] = await tx
      .select()
      .from(gymClasses)
      .where(and(eq(gymClasses.id, classId), eq(gymClasses.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!cls) throw new ClassError("Class not found");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ClassError("Invalid booking date");
    if (date < todayIST()) throw new ClassError("Cannot book a past date");
    if (!classRunsOn(cls.days, date)) {
      throw new ClassError(`This class runs on ${cls.days} — please pick a matching date`);
    }

    const [member] = await tx
      .select({
        id: members.id,
        status: members.status,
        deletedAt: members.deletedAt,
      })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1);
    if (!member) throw new ClassError("Member not found");
    if (
      member.deletedAt ||
      member.status === "blocked" ||
      member.status === "cancelled"
    ) {
      throw new ClassError("This membership cannot book classes");
    }

    const [existing] = await tx
      .select({ id: classBookings.id })
      .from(classBookings)
      .where(
        and(
          eq(classBookings.classId, classId),
          eq(classBookings.memberId, memberId),
          eq(classBookings.date, date),
          sql`${classBookings.status} in ('booked','waitlist')`
        )
      )
      .limit(1);
    if (existing) throw new ClassError("Member is already booked or waitlisted");

    const [countRow] = await tx
      .select({ booked: sql<number>`count(*)::int` })
      .from(classBookings)
      .where(
        and(
          eq(classBookings.classId, classId),
          eq(classBookings.date, date),
          eq(classBookings.status, "booked")
        )
      );

    // Fairness: if anyone is already waitlisted for this class/date, new
    // bookings join the queue instead of jumping ahead after a cancellation.
    const [waitlistRow] = await tx
      .select({ id: classBookings.id })
      .from(classBookings)
      .where(
        and(
          eq(classBookings.classId, classId),
          eq(classBookings.date, date),
          eq(classBookings.status, "waitlist")
        )
      )
      .limit(1);
    const status =
      (countRow?.booked ?? 0) >= cls.capacity || waitlistRow
        ? "waitlist"
        : "booked";

    await tx.insert(classBookings).values({ classId, memberId, date, status });
    return { status };
  });
}

export async function listPtPacks(gymId: string): Promise<PtPackRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: ptPacks.id,
        memberName: users.name,
        trainerName: sql<string | null>`(select u.name from staff s join users u on u.id = s.user_id where s.id = ${ptPacks.trainerId})`,
        total: ptPacks.sessionsTotal,
        used: ptPacks.sessionsUsed,
        expiry: ptPacks.expiry,
      })
      .from(ptPacks)
      .innerJoin(members, eq(members.id, ptPacks.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.gymId, gymId))
      .orderBy(desc(ptPacks.createdAt))
      .limit(30);

    return rows.map((r) => ({
      ...r,
      balance: Math.max(0, r.total - r.used),
    }));
  });
}

export async function createPtPack(
  gymId: string,
  input: { memberId: string; sessionsTotal: number; expiry?: string; trainerId?: string | null }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [member] = await tx
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.id, input.memberId), eq(members.gymId, gymId)))
      .limit(1);
    if (!member) throw new ClassError("Member not found in this gym");
    // Validate trainer belongs to this gym when provided.
    const trainerId: string | null = input.trainerId || null;
    if (trainerId) {
      const [t] = await tx
        .select({ id: staff.id })
        .from(staff)
        .where(and(eq(staff.id, trainerId), eq(staff.gymId, gymId)))
        .limit(1);
      if (!t) throw new ClassError("Trainer not found");
    }

    const [row] = await tx
      .insert(ptPacks)
      .values({
        memberId: input.memberId,
        trainerId,
        sessionsTotal: input.sessionsTotal,
        expiry: input.expiry || null,
      })
      .returning({ id: ptPacks.id });
    return { id: row.id };
  });
}

export type MemberBookingRow = {
  id: string;
  classTitle: string;
  date: string;
  status: string;
  time: string;
};

export async function listMemberBookings(
  gymId: string,
  memberId: string
): Promise<MemberBookingRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: classBookings.id,
        classTitle: gymClasses.title,
        date: classBookings.date,
        status: classBookings.status,
        time: gymClasses.time,
      })
      .from(classBookings)
      .innerJoin(gymClasses, eq(gymClasses.id, classBookings.classId))
      .where(eq(classBookings.memberId, memberId))
      .orderBy(asc(classBookings.date));

    return rows;
  });
}

export async function cancelBooking(
  gymId: string,
  bookingId: string,
  memberId: string
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select()
      .from(classBookings)
      .where(and(eq(classBookings.id, bookingId), eq(classBookings.memberId, memberId)))
      .limit(1);
    if (!row) throw new ClassError("Booking not found");
    if (row.status === "cancelled" || row.status === "done") {
      throw new ClassError("Booking is already cancelled or completed");
    }
    await tx
      .update(classBookings)
      .set({ status: "cancelled" })
      .where(eq(classBookings.id, bookingId));

    // Promote the earliest waitlisted member into the freed place.
    if (row.status === "booked") {
      const [next] = await tx
        .select({ id: classBookings.id })
        .from(classBookings)
        .where(
          and(
            eq(classBookings.classId, row.classId),
            eq(classBookings.date, row.date),
            eq(classBookings.status, "waitlist")
          )
        )
        .orderBy(asc(classBookings.createdAt))
        .limit(1);
      if (next) {
        await tx
          .update(classBookings)
          .set({ status: "booked" })
          .where(eq(classBookings.id, next.id));
      }
    }
  });
}

export async function completePtSession(
  gymId: string,
  ptPackId: string
): Promise<{ balanceLeft: number }> {
  return withTenant(gymId, async (tx) => {
    const [pack] = await tx
      .select({ pack: ptPacks })
      .from(ptPacks)
      .innerJoin(members, eq(members.id, ptPacks.memberId))
      .where(and(eq(ptPacks.id, ptPackId), eq(members.gymId, gymId)))
      .limit(1)
      .for("update");
    const packRow = pack?.pack;
    if (!packRow) throw new ClassError("PT pack not found");
    if (packRow.expiry && packRow.expiry < todayIST()) {
      throw new ClassError("This PT pack has expired");
    }
    if (packRow.sessionsUsed >= packRow.sessionsTotal) throw new ClassError("No PT sessions left");

    await tx.insert(ptSessions).values({
      ptPackId,
      startAt: new Date(),
      status: "done",
    });

    const used = packRow.sessionsUsed + 1;
    const updated = await tx
      .update(ptPacks)
      .set({ sessionsUsed: used })
      .where(
        and(
          eq(ptPacks.id, ptPackId),
          sql`${ptPacks.sessionsUsed} < ${ptPacks.sessionsTotal}`
        )
      )
      .returning({ id: ptPacks.id });
    if (!updated.length) throw new ClassError("No PT sessions left");
    return { balanceLeft: Math.max(0, packRow.sessionsTotal - used) };
  });
}
