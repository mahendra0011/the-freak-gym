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

export type StaffProfileMeta = {
  joiningDate?: string;
  bloodGroup?: string;
  address?: string;
  shift?: string;
  shiftStart?: string;
  shiftEnd?: string;
  employmentType?: string;
  weeklyOff?: string;
  salaryType?: string;
  perSessionRate?: number;
  commissionPercent?: number;
  overtimeRate?: number;
  bankOrUpi?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  emergencyRelation?: string;
  specialization?: string;
  experienceYears?: number;
  certifications?: string;
  certExpiry?: string;
  maxCapacity?: number;
  docType?: string;
  docNumber?: string;
  docUrl?: string;
  selectedSections?: string[];
};

export type StaffRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  gender: string | null;
  dob: string | null;
  preset: string;
  accessLevel: string;
  permissions: string[];
  revenueVisible: boolean;
  isActive: boolean;
  salaryAmount: number | null;
  storeDiscountLimit: number;
  hoursThisMonth: number;
  profile: StaffProfileMeta;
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
        gender: users.gender,
        dob: users.dob,
        preset: staff.presetRole,
        accessLevel: staff.accessLevel,
        permissionsJson: staff.permissionsJson,
        salaryJson: staff.salaryJson,
        storeDiscountLimit: staff.storeDiscountLimit,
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
      const sj =
        r.salaryJson && typeof r.salaryJson === "object"
          ? (r.salaryJson as Record<string, unknown>)
          : {};
      const profile: StaffProfileMeta =
        sj.profile && typeof sj.profile === "object"
          ? (sj.profile as StaffProfileMeta)
          : {};
      return {
        id: r.id,
        name: r.name,
        phone: r.phone,
        email: r.email,
        gender: r.gender,
        dob: r.dob,
        preset: r.preset,
        accessLevel: r.accessLevel,
        permissions: perms,
        revenueVisible: perms.includes("reports.revenue"),
        isActive: r.isActive,
        salaryAmount: typeof sj.amount === "number" ? sj.amount : sj.amount ? Number(sj.amount) : null,
        storeDiscountLimit: Number(r.storeDiscountLimit ?? 0),
        hoursThisMonth: Math.round(Number(r.hoursMonth ?? 0) * 10) / 10,
        profile,
      };
    });
  });
}

const SECTION_TO_PERMS: Record<string, Permission[]> = {
  Members: ["members.view", "members.create", "members.edit"],
  Attendance: ["attendance.manage"],
  "Billing & Dues": ["billing.collect"],
  Leads: ["crm.manage"],
  PT: ["training.assign"],
  Classes: ["training.assign"],
  Plans: ["plans.manage"],
  Expenses: ["reports.view", "store.expenses"],
  "Cash book": ["reports.view"],
  Reports: ["reports.view", "store.reports"],
  "Inventory & Equipment": ["inventory.manage", "store.products", "store.purchase", "store.suppliers"],
  Lockers: ["inventory.manage"],
  "Messages & Campaigns": ["crm.manage"],
  "Workouts & Diet": ["training.assign"],
  "Form checks": ["training.assign"],
  Challenges: ["crm.manage"],
  Staff: ["staff.manage"],
  Settings: ["settings.manage", "store.settings"],
  "Store POS": ["store.dashboard", "store.pos", "store.dues.collect", "store.customers"],
  Audit: ["reports.view"],
};

function computeStaffOverrides(
  preset: StaffPreset,
  accessLevel: AccessLevel,
  revenueVisible: boolean,
  selectedSections?: string[]
): Permission[] | null {
  let perms: Permission[];
  if (selectedSections) {
    // Explicit [] = owner ne sab sections hata diye -> something also mat do (fail-closed).
    const set = new Set<Permission>();
    for (const sec of selectedSections) {
      for (const p of SECTION_TO_PERMS[sec] ?? []) set.add(p);
    }
    if (revenueVisible) set.add("reports.revenue");
    perms = Array.from(set);
  } else {
    if (revenueVisible) return null;
    perms = permissionsForStaff(preset, accessLevel).filter((p) => p !== "reports.revenue");
  }
  return applyAccessLevelSafe(perms, accessLevel);
}

function applyAccessLevelSafe(perms: Permission[], accessLevel: AccessLevel): Permission[] {
  return permissionsForStaff("manager", accessLevel, perms);
}

export async function createStaff(
  gymId: string,
  input: {
    name: string;
    phone: string;
    email?: string;
    gender?: string;
    dob?: string;
    preset: StaffPreset;
    accessLevel: AccessLevel;
    revenueVisible: boolean;
    salaryAmount?: number;
    storeDiscountLimit?: number;
    profile?: StaffProfileMeta;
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
        gender: (input.gender === "male" || input.gender === "female" || input.gender === "other" ? input.gender : null),
        dob: input.dob?.trim() || null,
        role: "staff",
      })
      .returning({ id: users.id });

    const overrides = computeStaffOverrides(
      input.preset,
      input.accessLevel,
      input.revenueVisible,
      input.profile?.selectedSections
    );

    const hasProfile = input.profile && Object.keys(input.profile).length > 0;
    const salaryJson =
      input.salaryAmount != null || hasProfile
        ? {
            amount: input.salaryAmount ?? 0,
            basis: "monthly",
            profile: input.profile ?? {},
          }
        : null;

    const [row] = await tx
      .insert(staff)
      .values({
        userId: createdUser.id,
        gymId,
        presetRole: input.preset,
        accessLevel: input.accessLevel,
        permissionsJson: overrides,
        salaryJson,
        storeDiscountLimit: String(Math.min(100, Math.max(0, input.storeDiscountLimit ?? 0))),
      })
      .returning({ id: staff.id });

    return { id: row.id };
  });
}

/** Edit staff details (user row + preset/access/salary/profile). */
export async function updateStaff(
  gymId: string,
  staffId: string,
  input: {
    name: string;
    phone: string;
    email?: string;
    gender?: string;
    dob?: string;
    preset: StaffPreset;
    accessLevel: AccessLevel;
    revenueVisible: boolean;
    salaryAmount?: number;
    storeDiscountLimit?: number;
    profile?: StaffProfileMeta;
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
        gender: (input.gender === "male" || input.gender === "female" || input.gender === "other" ? input.gender : null),
        dob: input.dob?.trim() || null,
      })
      .where(eq(users.id, row.userId));

    const overrides = computeStaffOverrides(
      input.preset,
      input.accessLevel,
      input.revenueVisible,
      input.profile?.selectedSections
    );

    const hasProfile = input.profile && Object.keys(input.profile).length > 0;
    const salaryJson =
      input.salaryAmount != null || hasProfile
        ? {
            amount: input.salaryAmount ?? 0,
            basis: "monthly",
            profile: input.profile ?? {},
          }
        : null;

    await tx
      .update(staff)
      .set({
        presetRole: input.preset,
        accessLevel: input.accessLevel,
        permissionsJson: overrides,
        salaryJson,
        storeDiscountLimit: String(Math.min(100, Math.max(0, input.storeDiscountLimit ?? 0))),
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
