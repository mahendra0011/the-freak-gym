import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, checkJsonPost } from "@/lib/auth/guard";
import { checkOtp } from "@/lib/auth/otp";
import { normalizePhone } from "@/lib/auth/phone";
import { findUserByPhone, permissionsForUser } from "@/lib/auth/service";
import { createSession } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";

const bodySchema = z.object({
  phone: z.string().min(10),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit OTP"),
});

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
    return apiError(400, "INVALID_BODY", "Enter valid OTP details", parsed.error.flatten());
  }
  if (!isDbConfigured()) {
    return apiError(503, "DB_NOT_CONFIGURED", "Database is not configured");
  }

  const phone = normalizePhone(parsed.data.phone);

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`otp-verify-phone:${phone}`, 10, 15 * 60 * 1000)) {
    return apiError(429, "RATE_LIMITED", "Too many verification attempts. Please wait a few minutes and try again.");
  }

  const checked = await checkOtp(phone, parsed.data.code);
  if (!checked.ok) {
    return apiError(401, "INVALID_OTP", checked.error);
  }

  const user = await findUserByPhone(phone);
  if (!user) {
    return apiError(404, "USER_NOT_FOUND", "No account on this number. Sign up first.");
  }
  if (!user.isActive) {
    return apiError(403, "ACCOUNT_DISABLED", "This account is disabled. Please talk to the gym.");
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
