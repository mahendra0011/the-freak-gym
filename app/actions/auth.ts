"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession } from "@/lib/auth/session";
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

type Result = { ok: boolean; error?: string; devCode?: string };

const NO_DB: Result = {
  ok: false,
  error: "Database configured nahi hai (DATABASE_URL missing)",
};

/* ------------------------------------------------------------------ */
/* Email + password                                                    */
/* ------------------------------------------------------------------ */

export async function emailLogin(input: {
  email: string;
  password: string;
}): Promise<Result> {
  const parsed = loginEmailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Email aur password sahi daalo" };

  if (!getDb()) return NO_DB;

  const user = await findUserByEmail(parsed.data.email);
  const valid = await verifyPassword(parsed.data.password, user?.passwordHash);

  if (!user || !valid) return { ok: false, error: "Email ya password galat hai" };
  if (!user.isActive) return { ok: false, error: "Ye account band hai, gym se baat karo" };

  await createSession(user.id);
  return { ok: true };
}

export async function emailSignup(input: {
  name: string;
  email: string;
  password: string;
}): Promise<Result> {
  const parsed = signupEmailSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Form sahi nahi hai" };
  }

  const db = getDb();
  if (!db) return NO_DB;

  const email = parsed.data.email.trim().toLowerCase();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing) return { ok: false, error: "Ye email pehle se registered hai" };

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

  if (!created) return { ok: false, error: "Account ban nahi paya, dobara try karo" };

  await createSession(created.id);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Phone OTP                                                           */
/* ------------------------------------------------------------------ */

export async function sendPhoneOtp(input: {
  phone: string;
  mode: "login" | "signup";
  name?: string;
}): Promise<Result> {
  const phone = normalizePhone(input.phone);
  const schema = input.mode === "login" ? loginPhoneSchema : signupPhoneSchema;
  const parsed = schema.safeParse({ phone, name: input.name ?? "" });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Number sahi daalo" };
  }

  if (!getDb()) return NO_DB;

  const existing = await findUserByPhone(phone);
  if (input.mode === "login" && !existing) {
    return { ok: false, error: "Is number par account nahi hai, pehle sign up karo" };
  }
  if (input.mode === "signup" && existing) {
    return { ok: false, error: "Ye number pehle se registered hai, sign in karo" };
  }

  const otp = await issueOtp(phone);
  if (!otp.ok) return { ok: false, error: otp.error };

  // SMS provider (MSG91/Twilio) integration pending.
  const smsConfigured = Boolean(process.env.MSG91_AUTH_KEY);
  console.log(`[FREAK OTP] +91 ${phone} → ${otp.code}`);

  if (!smsConfigured && process.env.NODE_ENV === "production") {
    return { ok: false, error: "SMS service abhi configured nahi hai" };
  }

  return { ok: true, devCode: smsConfigured ? undefined : otp.code };
}

export async function verifyPhoneOtp(input: {
  phone: string;
  code: string;
  mode: "login" | "signup";
  name?: string;
}): Promise<Result> {
  const phone = normalizePhone(input.phone);

  const checked = await checkOtp(phone, input.code);
  if (!checked.ok) return { ok: false, error: checked.error };

  const db = getDb();
  if (!db) return NO_DB;

  let user = await findUserByPhone(phone);

  if (!user) {
    if (input.mode === "login") {
      return { ok: false, error: "Account nahi mila, pehle sign up karo" };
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

  if (!user) return { ok: false, error: "Account ban nahi paya" };
  if (!user.isActive) {
    return { ok: false, error: "Account blocked hai, gym se contact karo" };
  }

  await createSession(user.id);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Session                                                             */
/* ------------------------------------------------------------------ */

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/auth");
}
