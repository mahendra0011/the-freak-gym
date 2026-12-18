"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  createDemoSession,
  createSession,
  demoLoginEnabled,
  DEMO_EMAIL,
  DEMO_OWNER_EMAIL,
  destroySession,
  isDemoAccountEmail,
  revokeAllSessions,
} from "@/lib/auth/session";
import { checkOtp, issueOtp } from "@/lib/auth/otp";
import { normalizePhone } from "@/lib/auth/phone";
import {
  findUserByEmail,
  findUserByPhone,
} from "@/lib/auth/service";
import {
  loginEmailSchema,
  loginPhoneSchema,
  signupEmailSchema,
  signupPhoneSchema,
} from "@/lib/auth-schema";

type Result = {
  ok: boolean;
  error?: string;
  devCode?: string;
  role?: string;
  /** Account exists but its email still needs OTP verification before sign-in. */
  needsVerification?: boolean;
};

/** Self-signup member accounts (no gym yet) must prove inbox ownership. */
function needsEmailVerification(user: {
  role: string;
  gymId: string | null;
  emailVerifiedAt: Date | null;
}): boolean {
  return user.role === "member" && !user.gymId && !user.emailVerifiedAt;
}

const NO_DB: Result = {
  ok: false,
  error: "Database is not configured yet. Please try again later.",
};

/* ------------------------------------------------------------------ */
/* Email + password                                                    */
/* ------------------------------------------------------------------ */

export async function emailLogin(input: {
  email: string;
  password: string;
}): Promise<Result> {
  const parsed = loginEmailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please enter a valid email and password" };

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`login:${parsed.data.email.toLowerCase()}`, 10, 15 * 60 * 1000)) {
    return { ok: false, error: "Too many login attempts. Please wait a few minutes and try again." };
  }

  if (!getDb()) return NO_DB;

  // Seeded demo accounts must never authenticate through normal password
  // login when demo login is disabled (production default).
  if (isDemoAccountEmail(parsed.data.email) && !demoLoginEnabled()) {
    return { ok: false, error: "Invalid email or password" };
  }

  const user = await findUserByEmail(parsed.data.email);
  const valid = await verifyPassword(parsed.data.password, user?.passwordHash);

  if (!user || !valid) return { ok: false, error: "Invalid email or password" };
  if (!user.isActive) return { ok: false, error: "This account is disabled. Please contact the gym" };

  if (needsEmailVerification(user)) {
    return {
      ok: false,
      needsVerification: true,
      error: "Please verify your email first — enter the 6-digit code we sent you.",
    };
  }

  await createSession(user.id);
  return { ok: true, role: user.role };
}

export async function emailSignup(input: {
  name: string;
  email: string;
  password: string;
}): Promise<Result> {
  const parsed = signupEmailSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (
    rateLimited(
      `email-signup:${parsed.data.email.trim().toLowerCase()}`,
      5,
      15 * 60 * 1000
    )
  ) {
    return { ok: false, error: "Too many signup attempts. Please wait a few minutes and try again." };
  }

  const db = getDb();
  if (!db) return NO_DB;

  const email = parsed.data.email.trim().toLowerCase();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing) return { ok: false, error: "This email is already registered" };

  const passwordHash = await hashPassword(parsed.data.password);
  const [created] = await db
    .insert(users)
    .values({
      name: parsed.data.name.trim(),
      email,
      passwordHash,
      role: "member",
    })
    .returning({ id: users.id });

  if (!created) return { ok: false, error: "Could not create your account. Please try again" };

  // No session yet: the account activates only after the owner proves inbox
  // ownership via the emailed verification code (purpose "verify-email").
  const otp = await issueOtp(`email:${email}`, "verify-email");
  if (!otp.ok) {
    return { ok: false, needsVerification: true, error: otp.error };
  }

  const { sendOtpEmail, emailConfigured } = await import("@/lib/auth/email");
  if (emailConfigured()) {
    const sent = await sendOtpEmail(email, otp.code);
    if (!sent.sent) {
      // Email not done to adhoora account na chhodo - retry on "already registered" aata was.
      await db.delete(users).where(eq(users.id, created.id));
      return {
        ok: false,
        needsVerification: true,
        error: "Could not send the verification email. Please tap Resend.",
      };
    }
    return { ok: true, needsVerification: true };
  }

  if (process.env.NODE_ENV !== "production") console.log(`[FREAK EMAIL VERIFY] ${email} → ${otp.code}`);
  if (process.env.NODE_ENV === "production") {
    return {
      ok: false,
      needsVerification: true,
      error: "Email verification is not available right now. Please try again later.",
    };
  }
  return { ok: true, needsVerification: true, devCode: otp.code };
}

/** Resends the email verification code (signup completion + unverified login). */
export async function sendEmailVerificationOtp(input: {
  email: string;
}): Promise<Result> {
  const email = (input.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Enter a valid email address" };
  }
  if (!getDb()) return NO_DB;

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`email-verify-send:${email}`, 3, 60 * 1000)) {
    return { ok: false, error: "Please wait a minute before requesting another code." };
  }

  const user = await findUserByEmail(email);
  if (!user) return { ok: true }; // generic: never reveal account existence here

  const otp = await issueOtp(`email:${email}`, "verify-email");
  if (!otp.ok) return { ok: false, error: otp.error };

  const { sendOtpEmail, emailConfigured } = await import("@/lib/auth/email");
  if (emailConfigured()) {
    const sent = await sendOtpEmail(email, otp.code);
    if (!sent.sent) {
      return { ok: false, error: "Could not send the email. Please try again in a moment." };
    }
    return { ok: true };
  }

  if (process.env.NODE_ENV !== "production") console.log(`[FREAK EMAIL VERIFY] ${email} → ${otp.code}`);
  if (process.env.NODE_ENV === "production") {
    return { ok: false, error: "Email verification is not available right now." };
  }
  return { ok: true, devCode: otp.code };
}

/** Verifies the email code AND the password, marks the email verified, signs in. */
export async function verifyEmailAndLogin(input: {
  email: string;
  password: string;
  code: string;
}): Promise<Result> {
  const email = (input.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Enter a valid email address" };
  }
  if (!getDb()) return NO_DB;

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`email-verify-attempt:${email}`, 10, 15 * 60 * 1000)) {
    return { ok: false, error: "Too many verification attempts. Please wait a few minutes and try again." };
  }

  const user = await findUserByEmail(email);
  const valid = await verifyPassword(input.password ?? "", user?.passwordHash);
  if (!user || !valid) return { ok: false, error: "Invalid email or password" };
  if (!user.isActive) return { ok: false, error: "This account is disabled. Please contact the gym" };

  const checked = await checkOtp(`email:${email}`, input.code ?? "", "verify-email");
  if (!checked.ok) return { ok: false, needsVerification: true, error: checked.error };

  const db = getDb();
  if (!db) return NO_DB;
  await db
    .update(users)
    .set({ emailVerifiedAt: new Date() })
    .where(eq(users.id, user.id));

  await createSession(user.id);
  return { ok: true, role: user.role };
}

/* ------------------------------------------------------------------ */
/* Phone OTP                                                           */
/* ------------------------------------------------------------------ */

export async function sendPhoneOtp(input: {
  phone: string;
  mode: "login" | "signup";
  name?: string;
  channel?: "sms" | "whatsapp";
}): Promise<Result> {
  const phone = normalizePhone(input.phone);
  const schema = input.mode === "login" ? loginPhoneSchema : signupPhoneSchema;
  const parsed = schema.safeParse({ phone, name: input.name ?? "" });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please enter a valid mobile number" };
  }

  if (!getDb()) return NO_DB;

  // SMS cost abuse: per-IP limit (per-phone 60s cooldown issueOtp me is) -
  // otherwise numbers rotate and unlimited SMS bheje ja can.
  {
    const { headers } = await import("next/headers");
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
    const { rateLimited } = await import("@/lib/auth/rate-limit");
    if (rateLimited(`otp-send:${ip}`, 8, 15 * 60 * 1000)) {
      return { ok: false, error: "Too many OTP requests. Please wait a few minutes and try again." };
    }
  }

  const existing = await findUserByPhone(phone);
  if (input.mode === "login" && !existing) {
    return { ok: false, error: "No account found for this number. Please sign up first" };
  }
  if (input.mode === "signup" && existing) {
    return { ok: false, error: "This number is already registered. Please sign in" };
  }

  const otp = await issueOtp(phone);
  if (!otp.ok) return { ok: false, error: otp.error };

  if (input.channel === "whatsapp") {
    const { sendOtpWhatsApp, whatsappConfigured } = await import("@/lib/auth/whatsapp");
    if (whatsappConfigured()) {
      const sent = await sendOtpWhatsApp(phone, otp.code);
      if (!sent.sent) {
        return { ok: false, error: "Could not send the OTP on WhatsApp. Please try SMS instead." };
      }
      return { ok: true };
    }
    if (process.env.NODE_ENV === "production") {
      return { ok: false, error: "WhatsApp OTP is not configured yet. Please choose SMS." };
    }
    console.log(`[FREAK OTP][WhatsApp] +91 ${phone} → ${otp.code}`);
    return { ok: true, devCode: otp.code };
  }

  const { sendOtpSms, smsConfigured } = await import("@/lib/auth/sms");
  if (smsConfigured()) {
    const sent = await sendOtpSms(phone, otp.code);
    if (!sent.sent) {
      return { ok: false, error: "Could not send the OTP SMS. Please try again in a moment." };
    }
    return { ok: true };
  }

  if (process.env.NODE_ENV !== "production") console.log(`[FREAK OTP] +91 ${phone} → ${otp.code}`);
  if (process.env.NODE_ENV === "production") {
    return { ok: false, error: "SMS service is not configured yet" };
  }
  return { ok: true, devCode: otp.code };
}

export async function verifyPhoneOtp(input: {
  phone: string;
  code: string;
  mode: "login" | "signup";
  name?: string;
}): Promise<Result> {
  const phone = normalizePhone(input.phone);

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`otp-verify-phone:${phone}`, 10, 15 * 60 * 1000)) {
    return { ok: false, error: "Too many verification attempts. Please wait a few minutes and try again." };
  }

  const checked = await checkOtp(phone, input.code);
  if (!checked.ok) return { ok: false, error: checked.error };

  const db = getDb();
  if (!db) return NO_DB;

  let user = await findUserByPhone(phone);

  if (!user) {
    if (input.mode === "login") {
      return { ok: false, error: "Account not found. Please sign up first" };
    }

    [user] = await db
      .insert(users)
      .values({
        name: input.name?.trim() || "Member",
        phone,
        role: "member",
        phoneVerifiedAt: new Date(),
      })
      .returning();
  }

  if (!user) return { ok: false, error: "Could not create your account" };
  if (!user.isActive) {
    return { ok: false, error: "This account is disabled. Please contact the gym" };
  }

  await createSession(user.id);
  return { ok: true, role: user.role };
}

/* ------------------------------------------------------------------ */
/* Demo account                                                        */
/* ------------------------------------------------------------------ */

/**
 * One-tap demo login.
 * - With a database: logs in as the seeded demo member
 *   (demo@thefreakgym.in, created by `npm run db:seed`).
 * - Without a database (local UI testing): dev signed-cookie session.
 * Enabled by default; set DEMO_LOGIN_ENABLED=false to disable.
 */
export async function demoLogin(
  demoRole: "member" | "owner" = "member"
): Promise<Result> {
  if (!demoLoginEnabled()) {
    return { ok: false, error: "Demo login is disabled" };
  }

  const db = getDb();
  if (db) {
    const email = demoRole === "owner" ? DEMO_OWNER_EMAIL : DEMO_EMAIL;
    const demoUser = await findUserByEmail(email);
    if (demoUser?.isActive) {
      await createSession(demoUser.id);
      return { ok: true, role: demoUser.role };
    }
  }

  await createDemoSession(demoRole);
  return { ok: true, role: demoRole };
}

/* ------------------------------------------------------------------ */
/* Session                                                             */
/* ------------------------------------------------------------------ */

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/auth");
}

/** Email OTP: issue a 6-digit code to the user's inbox (Resend). */
export async function sendEmailOtp(input: {
  email: string;
  mode: "login" | "signup";
}): Promise<Result> {
  const email = (input.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Enter a valid email address" };
  }
  if (!getDb()) return NO_DB;

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`email-otp-send:${email}`, 3, 60 * 1000)) {
    return { ok: false, error: "Please wait a minute before requesting another code." };
  }

  const existing = await findUserByEmail(email);
  if (input.mode === "login" && !existing) {
    return { ok: false, error: "No account found for this email. Please sign up first" };
  }
  if (input.mode === "signup" && existing) {
    return { ok: false, error: "This email is already registered. Please sign in" };
  }

  const otp = await issueOtp(`email:${email}`);
  if (!otp.ok) return { ok: false, error: otp.error };

  const { sendOtpEmail, emailConfigured } = await import("@/lib/auth/email");
  if (emailConfigured()) {
    const sent = await sendOtpEmail(email, otp.code);
    if (!sent.sent) {
      return { ok: false, error: "Could not send the email. Please try again in a moment." };
    }
    return { ok: true };
  }

  if (process.env.NODE_ENV !== "production") console.log(`[FREAK EMAIL OTP] ${email} → ${otp.code}`);
  if (process.env.NODE_ENV === "production") {
    return { ok: false, error: "Email service is not configured yet" };
  }
  return { ok: true, devCode: otp.code };
}

/** Email OTP: verify code, create account on signup, sign in. */
export async function verifyEmailOtp(input: {
  email: string;
  code: string;
  mode: "login" | "signup";
  name?: string;
}): Promise<Result> {
  const email = (input.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Enter a valid email address" };
  }
  if (!getDb()) return NO_DB;

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`otp-verify-email:${email}`, 10, 15 * 60 * 1000)) {
    return { ok: false, error: "Too many verification attempts. Please wait a few minutes and try again." };
  }

  const checked = await checkOtp(`email:${email}`, input.code);
  if (!checked.ok) return { ok: false, error: checked.error };

  const db = getDb();
  if (!db) return NO_DB;

  let user = await findUserByEmail(email);
  // Account-squatting guard: if is email par first se unverified password
  // account pada is (planted before or after OTP issue), inbox owner jo now
  // control prove kar chuka is account adopt kare aur planted password wipe ho.
  if (user && user.passwordHash && (!user.emailVerifiedAt || user.createdAt > checked.issuedAt)) {
    await db
      .update(users)
      .set({ passwordHash: null })
      .where(eq(users.id, user.id));
    await revokeAllSessions(user.id).catch(() => {});
    user = { ...user, passwordHash: null };
  }
  if (!user) {
    if (input.mode === "login") {
      return { ok: false, error: "No account found for this email. Please sign up first" };
    }
    const [created] = await db
      .insert(users)
      .values({
        name: input.name?.trim() || "Member",
        email,
        role: "member",
      })
      .returning();
    user = created;
  }
  if (!user) return { ok: false, error: "Could not create your account" };
  if (!user.isActive) {
    return { ok: false, error: "This account is disabled. Please contact the gym" };
  }

  await createSession(user.id);
  return { ok: true, role: user.role };
}

/* ------------------------------------------------------------------ */
/* Password reset (email OTP -> set new password)                      */
/* ------------------------------------------------------------------ */

/** Sends a reset OTP to the account email (purpose="reset", 10-min TTL). */
export async function requestPasswordReset(input: { email: string }): Promise<Result> {
  const email = (input.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Enter a valid email address" };
  }
  if (!getDb()) return NO_DB;

  const existing = await findUserByEmail(email);
  // Anti-enumeration: identical response whether or not an account exists.
  if (!existing || !existing.isActive) {
    return { ok: true };
  }

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`pw-reset-send:${email}`, 3, 60 * 1000)) {
    return { ok: false, error: "Please wait a minute before requesting another code." };
  }

  const otp = await issueOtp(`email:${email}`, "reset");
  if (!otp.ok) return { ok: false, error: otp.error };

  const { sendOtpEmail, emailConfigured } = await import("@/lib/auth/email");
  if (emailConfigured()) {
    const sent = await sendOtpEmail(email, otp.code);
    if (!sent.sent) {
      return { ok: false, error: "Could not send the email. Please try again in a moment." };
    }
    return { ok: true };
  }

  if (process.env.NODE_ENV !== "production") console.log(`[FREAK PW RESET] ${email} → ${otp.code}`);
  if (process.env.NODE_ENV === "production") {
    return { ok: false, error: "Email service is not configured yet" };
  }
  return { ok: true, devCode: otp.code };
}

/** Verifies the reset OTP and sets a new password for the account. */
export async function resetPasswordWithOtp(input: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<Result> {
  const email = (input.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Enter a valid email address" };
  }
  const newPassword = input.newPassword ?? "";
  if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
    return { ok: false, error: "Password needs 8+ characters, one capital letter and one number" };
  }
  if (!getDb()) return NO_DB;

  const { rateLimited } = await import("@/lib/auth/rate-limit");
  if (rateLimited(`otp-reset-verify:${email}`, 10, 15 * 60 * 1000)) {
    return { ok: false, error: "Too many verification attempts. Please wait a few minutes and try again." };
  }

  const checked = await checkOtp(`email:${email}`, input.code, "reset");
  if (!checked.ok) return { ok: false, error: checked.error };

  const db = getDb();
  if (!db) return NO_DB;
  const user = await findUserByEmail(email);
  if (!user) return { ok: false, error: "Account not found" };
  if (!user.isActive) {
    return { ok: false, error: "This account is disabled. Please contact the gym" };
  }

  const { hashPassword } = await import("@/lib/auth/password");
  const { users } = await import("@/lib/db/schema");
  const { eq } = await import("drizzle-orm");
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(newPassword) })
    .where(eq(users.id, user.id));

  // A password reset must invalidate every pre-existing session.
  await revokeAllSessions(user.id);

  return { ok: true };
}
