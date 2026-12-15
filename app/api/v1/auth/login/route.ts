import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, checkJsonPost } from "@/lib/auth/guard";
import { verifyPassword } from "@/lib/auth/password";
import { findUserByEmail, permissionsForUser } from "@/lib/auth/service";
import {
  createSession,
  demoLoginEnabled,
  isDemoAccountEmail,
} from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";

const bodySchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});

/** Owner/staff console login (email + password). */
export async function POST(req: Request) {
  const csrfGuard = checkJsonPost(req);
  if (csrfGuard) return csrfGuard;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Send a JSON body");
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return apiError(400, "INVALID_BODY", "Enter email and password", parsed.error.flatten());
  }

  // Shared bucket with the server-action login (keyed on account, not on a
  // client-supplied proxy header that attackers can rotate).
  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`login:${parsed.data.email.toLowerCase()}`, 10, 15 * 60 * 1000)) {
    return apiError(429, "RATE_LIMITED", "Too many login attempts. Please wait a few minutes and try again.");
  }
  if (!isDbConfigured()) {
    return apiError(503, "DB_NOT_CONFIGURED", "Database is not configured");
  }

  if (isDemoAccountEmail(parsed.data.email) && !demoLoginEnabled()) {
    return apiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  }

  const user = await findUserByEmail(parsed.data.email.toLowerCase());
  const ok = await verifyPassword(parsed.data.password, user?.passwordHash);
  if (!user || !ok) {
    return apiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  }
  if (!user.isActive) {
    return apiError(403, "ACCOUNT_DISABLED", "This account is disabled");
  }
  if (user.role === "member") {
    return apiError(403, "MEMBER_USE_OTP", "Members sign in with phone OTP");
  }

  await createSession(user.id);
  const perms = await permissionsForUser(user);

  return NextResponse.json({
    data: {
      user: { id: user.id, name: user.name, role: user.role },
      permissions: perms,
    },
  });
}
