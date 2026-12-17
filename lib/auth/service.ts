import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { staff, users } from "@/lib/db/schema";
import {
  PERMISSIONS,
  permissionsForRole,
  type AccessLevel,
  type Permission,
  type StaffPreset,
} from "./permissions";
import type { SessionClaims } from "./session";

export type UserRow = typeof users.$inferSelect;
/** Back-compat alias used by lib/auth/session.ts. */
export type SessionUser = UserRow;

export async function findUserByPhone(phone: string): Promise<UserRow | null> {
  const db = getDb();
  if (!db) return null;
  const rows = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
  return rows[0] ?? null;
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const db = getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}

function parseOverrides(value: unknown): Permission[] | null {
  if (!Array.isArray(value)) return null;
  // An explicit array (even empty) is an override; only null/undefined means
  // "use preset defaults". Legacy rows are NULL, so they keep working.
  return value.filter((p): p is Permission =>
    (PERMISSIONS as readonly string[]).includes(String(p))
  );
}

/** Resolve the effective permission list for a signed-in user. */
export async function permissionsForUser(
  user: Pick<UserRow, "id" | "role">
): Promise<Permission[]> {
  if (user.role === "staff") {
    const db = getDb();
    if (!db) return [];
    const rows = await db
      .select()
      .from(staff)
      .where(eq(staff.userId, user.id))
      .limit(1);
    const row = rows[0];
    if (!row) return [];
    return permissionsForRole("staff", {
      preset: row.presetRole as StaffPreset,
      level: row.accessLevel as AccessLevel,
      overrides: parseOverrides(row.permissionsJson),
    });
  }
  return permissionsForRole(user.role);
}

/** Signed-cookie claims for a user (used by login flows). */
export async function claimsForUser(
  user: Pick<UserRow, "id" | "gymId" | "name" | "role">
): Promise<SessionClaims> {
  return {
    sub: user.id,
    gym: user.gymId,
    role: user.role,
    perms: await permissionsForUser(user),
    name: user.name,
    jti: randomUUID(),
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
  };
}
