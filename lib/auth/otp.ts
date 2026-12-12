import { createHash, randomInt } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { otpCodes } from "@/lib/db/schema";

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function hashCode(phone: string, code: string): string {
  return createHash("sha256").update(`freak:${phone}:${code}`).digest("hex");
}

export type OtpIssue =
  | { ok: true; code: string }
  | { ok: false; error: string };

/** Generates a 6-digit OTP (hash stored only), 60s resend cooldown. */
export async function issueOtp(phone: string): Promise<OtpIssue> {
  const db = getDb();
  if (!db) return { ok: false, error: "Database configured nahi hai" };

  const [recent] = await db
    .select({ createdAt: otpCodes.createdAt })
    .from(otpCodes)
    .where(eq(otpCodes.phone, phone))
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);

  if (recent && Date.now() - recent.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    return { ok: false, error: "60 second baad dobara code bhejo" };
  }

  const code = String(randomInt(100_000, 1_000_000));
  await db.insert(otpCodes).values({
    phone,
    codeHash: hashCode(phone, code),
    purpose: "login",
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  return { ok: true, code };
}

export type OtpCheck = { ok: true } | { ok: false; error: string };

/** Verifies the latest OTP; consumes on success, counts attempts on failure. */
export async function checkOtp(phone: string, code: string): Promise<OtpCheck> {
  const db = getDb();
  if (!db) return { ok: false, error: "Database configured nahi hai" };

  const [row] = await db
    .select()
    .from(otpCodes)
    .where(
      and(
        eq(otpCodes.phone, phone),
        isNull(otpCodes.consumedAt),
        gt(otpCodes.expiresAt, new Date())
      )
    )
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);

  if (!row) return { ok: false, error: "OTP expire ho gaya, dobara bhejo" };

  if (row.attempts >= MAX_ATTEMPTS) {
    return { ok: false, error: "Bahut zyada galat attempts, naya OTP bhejo" };
  }

  if (row.codeHash !== hashCode(phone, code)) {
    await db
      .update(otpCodes)
      .set({ attempts: row.attempts + 1 })
      .where(eq(otpCodes.id, row.id));
    return { ok: false, error: "Galat OTP" };
  }

  await db
    .update(otpCodes)
    .set({ consumedAt: new Date() })
    .where(eq(otpCodes.id, row.id));

  return { ok: true };
}
