import { and, asc, desc, eq, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { auditLogs, staff, users } from "@/lib/db/schema";
import { todayIST } from "./membership";
import {
  permissionsForStaff,
  type AccessLevel,
  type Permission,
  type StaffPreset,
} from "@/lib/auth/permissions";

export type StaffRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  preset: string;
  accessLevel: string;
  permissions: string[];
  revenueVisible: boolean;
  isActive: boolean;
  salaryAmount: number | null;
  hoursThisMonth: number;
};

export type AuditRow = {
  id: string;
  action: string;
  entity: string;
  actorName: string | null;
  at: string;
};

export async function listStaff(gymId: string): Promise<StaffRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: staff.id,
        name: users.name,
        phone: users.phone,
        email: users.email,
        preset: staff.presetRole,
        accessLevel: staff.accessLevel,
        permissionsJson: staff.permissionsJson,
        salaryJson: staff.salaryJson,
        isActive: users.isActive,
        hoursMonth: sql<number>`coalesce((select sum(extract(epoch from (sa.out_at - sa.in_at)) / 3600) from staff_attendance sa where sa.staff_id = ${staff.id} and sa.out_at is not null and to_char(sa.in_at at time zone 'Asia/Kolkata', 'YYYY-MM') = ${todayIST().slice(0, 7)}), 0)::float8`,
      })
      .from(staff)
      .innerJoin(users, eq(users.id, staff.userId))
      .orderBy(asc(users.name));

    return rows.map((r) => {
      const overrides = Array.isArray(r.permissionsJson)
        ? (r.permissionsJson as Permission[])
        : null;
      const perms = permissionsForStaff(
        r.preset as StaffPreset,
        r.accessLevel as AccessLevel,
        overrides
      );
      return {
        id: r.id,
        name: r.name,
        phone: r.phone,
        email: r.email,
        preset: r.preset,
        accessLevel: r.accessLevel,
        permissions: perms,
        revenueVisible: perms.includes("reports.revenue"),
        isActive: r.isActive,
        salaryAmount:
          r.salaryJson && typeof r.salaryJson === "object" && "amount" in (r.salaryJson as Record<string, unknown>)
            ? Number((r.salaryJson as Record<string, unknown>).amount)
            : null,
        hoursThisMonth: Math.round(Number(r.hoursMonth ?? 0) * 10) / 10,
      };
    });
  });
}

export async function createStaff(
  gymId: string,
  input: {
    name: string;
    phone: string;
    email?: string;
    preset: StaffPreset;
    accessLevel: AccessLevel;
    revenueVisible: boolean;
    salaryAmount?: number;
  }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.phone, input.phone))
      .limit(1);
    if (existing) throw new Error("This phone number is already registered");

    const [createdUser] = await tx
      .insert(users)
      .values({
        gymId,
        name: input.name.trim(),
        phone: input.phone,
        email: input.email?.trim().toLowerCase() || null,
        role: "staff",
      })
      .returning({ id: users.id });

    // null overrides = preset defaults. If revenue should be hidden,
    // store an explicit list without reports.revenue.
    let overrides: Permission[] | null = null;
    if (!input.revenueVisible) {
      overrides = permissionsForStaff(input.preset, input.accessLevel).filter(
        (p) => p !== "reports.revenue"
      );
    }

    const [row] = await tx
      .insert(staff)
      .values({
        userId: createdUser.id,
        gymId,
        presetRole: input.preset,
        accessLevel: input.accessLevel,
        permissionsJson: overrides,
        salaryJson: input.salaryAmount ? { amount: input.salaryAmount, basis: "monthly" } : null,
      })
      .returning({ id: staff.id });

    return { id: row.id };
  });
}

/** Edit staff details (user row + preset/access/salary). */
export async function updateStaff(
  gymId: string,
  staffId: string,
  input: {
    name: string;
    phone: string;
    email?: string;
    preset: StaffPreset;
    accessLevel: AccessLevel;
    revenueVisible: boolean;
    salaryAmount?: number;
  }
): Promise<void> {
  let identifiersChanged = false;
  let targetUserId: string | null = null;
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ userId: staff.userId })
      .from(staff)
      .where(and(eq(staff.id, staffId), eq(staff.gymId, gymId)))
      .limit(1);
    if (!row) throw new Error("Staff member not found");
    targetUserId = row.userId;

    const [dup] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.phone, input.phone))
      .limit(1);
    if (dup && dup.id !== row.userId) throw new Error("This phone number is already registered");

    const [current] = await tx
      .select({ phone: users.phone, email: users.email })
      .from(users)
      .where(eq(users.id, row.userId))
      .limit(1);
    identifiersChanged =
      !!current &&
      (current.phone !== input.phone ||
        (current.email ?? null) !== (input.email?.trim().toLowerCase() || null));

    await tx
      .update(users)
      .set({
        name: input.name.trim(),
        phone: input.phone,
        email: input.email?.trim().toLowerCase() || null,
      })
      .where(eq(users.id, row.userId));

    let overrides: Permission[] | null = null;
    if (!input.revenueVisible) {
      overrides = permissionsForStaff(input.preset, input.accessLevel).filter(
        (p) => p !== "reports.revenue"
      );
    }

    await tx
      .update(staff)
      .set({
        presetRole: input.preset,
        accessLevel: input.accessLevel,
        permissionsJson: overrides,
        salaryJson: input.salaryAmount ? { amount: input.salaryAmount, basis: "monthly" } : null,
      })
      .where(eq(staff.id, staffId));
  });
  // Rotating login identifiers must kill existing sessions (credential rotation).
  if (identifiersChanged && targetUserId) {
    const { revokeAllSessions } = await import("@/lib/auth/session");
    await revokeAllSessions(targetUserId).catch(() => {});
  }
}

/** Activate/deactivate a staff login (deactivated users cannot sign in). */
export async function setStaffActive(gymId: string, staffId: string, active: boolean): Promise<void> {
  let userId: string | null = null;
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ userId: staff.userId })
      .from(staff)
      .where(and(eq(staff.id, staffId), eq(staff.gymId, gymId)))
      .limit(1);
    if (!row) throw new Error("Staff member not found");
    userId = row.userId;
    await tx.update(users).set({ isActive: active }).where(eq(users.id, row.userId));
  });
  // Deactivation must revoke sessions so reactivation cannot resurrect
  // pre-deactivation cookies without a fresh login.
  if (!active && userId) {
    const { revokeAllSessions } = await import("@/lib/auth/session");
    await revokeAllSessions(userId).catch(() => {});
  }
}

export async function listAuditLogs(gymId: string): Promise<AuditRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entity: auditLogs.entity,
        actorName: users.name,
        at: auditLogs.at,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.actorId))
      .orderBy(desc(auditLogs.at))
      .limit(40);

    return rows.map((r) => ({ ...r, at: r.at.toISOString() }));
  });
}
