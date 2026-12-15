import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { sessions, users } from "@/lib/db/schema";
import { claimsForUser, permissionsForUser, type UserRow } from "./service";
import { hasPermission as hasPerm, type Permission } from "./permissions";
import { DEMO_EMAIL, DEMO_OWNER_EMAIL } from "./demo";

export const SESSION_COOKIE = "freak_session";

/** Signed-cookie session payload (HMAC-SHA256, JWT-like). */
export type SessionClaims = {
  sub: string;
  gym: string | null;
  role: "owner" | "staff" | "member";
  perms: Permission[];
  name: string;
  /** unix seconds */
  exp: number;
  /** per-login unique id so same-second logins never mint identical tokens */
  jti?: string;
  /** dev-only demo session (no DB row) */
  dev?: boolean;
};

export const DEMO_USER_ID = "demo-member";
export const DEMO_OWNER_ID = "demo-owner";

export { DEMO_EMAIL, DEMO_OWNER_EMAIL, isDemoAccountEmail } from "./demo";

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is required in production");
  }
  return "freak-os-dev-secret-change-me";
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function createSessionToken(claims: SessionClaims): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(
  token: string | undefined | null
): SessionClaims | null {
  if (!token) return null;

  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;

  const expected = sign(payload);
  const given = Buffer.from(signature);
  const want = Buffer.from(expected);
  if (given.length !== want.length || !timingSafeEqual(given, want)) {
    return null;
  }

  try {
    const claims = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as SessionClaims;
    if (!claims.sub || typeof claims.exp !== "number") return null;
    if (claims.exp * 1000 < Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}

/** Stable hash of the cookie token for the revocable `sessions` table. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function setSessionCookie(claims: SessionClaims): Promise<string> {
  const token = createSessionToken(claims);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(claims.exp * 1000),
  });
  return token;
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Dev/demo login: signed cookie only, no DB session row. */
export async function createDemoSession(
  demoRole: "member" | "owner" = "member"
): Promise<void> {
  const claims: SessionClaims = {
    sub: demoRole === "owner" ? DEMO_OWNER_ID : DEMO_USER_ID,
    gym: null,
    role: demoRole,
    perms: [],
    name: demoRole === "owner" ? "Demo Owner" : "Demo Member",
    jti: crypto.randomUUID(),
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
    dev: true,
  };
  await setSessionCookie(claims);
}

export function demoLoginEnabled(): boolean {
  // Production-safe default: demo accounts are OFF unless explicitly enabled.
  // Set DEMO_LOGIN_ENABLED=true only for staging/demo deployments.
  if (process.env.NODE_ENV === "production") {
    return process.env.DEMO_LOGIN_ENABLED === "true";
  }
  return process.env.DEMO_LOGIN_ENABLED !== "false";
}

/** Signs the cookie and records the revocable session row. */
export async function createSession(
  userId: string,
  meta?: { ip?: string; userAgent?: string }
): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("DB_NOT_CONFIGURED");

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw new Error("USER_NOT_FOUND");

  const claims = await claimsForUser(user);

  const token = await setSessionCookie(claims);

  await db.insert(sessions).values({
    userId: user.id,
    tokenHash: hashToken(token),
    ip: meta?.ip,
    userAgent: meta?.userAgent,
    expiresAt: new Date(claims.exp * 1000),
  });
}

/** Verified cookie claims (no DB roundtrip). */
export async function getSession(): Promise<SessionClaims | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

/**
 * Current user for this request, or null.
 * Checks the signed cookie AND that the session row is still valid (revocable).
 */
export const getSessionUser = cache(async (): Promise<UserRow | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const claims = verifySessionToken(token);
  if (!claims || !token) return null;

  // Demo session: no DB row, synthesize the user. Re-check enablement so a
  // previously minted dev cookie stops working once demo login is turned off.
  if (claims.dev) {
    if (!demoLoginEnabled()) return null;
    const now = new Date();
    return {
      id: claims.sub,
      gymId: null,
      phone: "9876543210",
      email: claims.role === "owner" ? DEMO_OWNER_EMAIL : DEMO_EMAIL,
      name: claims.name,
      role: claims.role,
      gender: null,
      dob: null,
      photoUrl: null,
      passwordHash: null,
      language: "en",
      unitsJson: null,
      phoneVerifiedAt: null,
      emailVerifiedAt: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    } as UserRow;
  }

  const db = getDb();
  if (!db) return null;

  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
        isNull(sessions.revokedAt)
      )
    )
    .limit(1);

  if (!row || !row.user.isActive) return null;
  return row.user;
});

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  if (token) {
    const db = getDb();
    if (db) {
      await db
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.tokenHash, hashToken(token)));
    }
  }

  await clearSessionCookie();
}

/** Revoke every DB session for a user (password reset, deactivation, identifier rotation). */
export async function revokeAllSessions(userId: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}

/** Page-level guard: redirects to /auth when not signed in. */
export async function requireUser(): Promise<UserRow> {
  const user = await getSessionUser();
  if (!user) redirect("/auth");
  return user;
}

/** Owner/staff guard: members are sent to their own dashboard. */
export async function requireStaff(): Promise<UserRow> {
  const user = await requireUser();
  if (user.role === "member") redirect("/member/dashboard");
  return user;
}

/** Effective permissions for the current user (owner = all). */
export async function currentPermissions(
  user: Pick<UserRow, "id" | "role">
): Promise<Permission[]> {
  return permissionsForUser(user);
}

/**
 * Staff + permission guard for owner-panel pages.
 * Owner always passes; staff without the permission go back to /owner.
 */
export async function requirePermission(
  permission: Permission
): Promise<UserRow> {
  const user = await requireStaff();
  const perms = await permissionsForUser(user);
  if (!hasPerm({ role: user.role, perms }, permission)) {
    redirect("/owner");
  }
  return user;
}
