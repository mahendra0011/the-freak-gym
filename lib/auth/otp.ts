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
export async function issueOtp(phone: string, purpose = "login"): Promise<OtpIssue> {
  const db = getDb();
  if (!db) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const [recent] = await db
    .select({ createdAt: otpCodes.createdAt })
    .from(otpCodes)
    .where(and(eq(otpCodes.phone, phone), eq(otpCodes.purpose, purpose)))
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);

  if (recent && Date.now() - recent.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    return { ok: false, error: "Please wait 60 seconds before requesting another code" };
  }

  const code = String(randomInt(100_000, 1_000_000));
  await db.insert(otpCodes).values({
    phone,
    codeHash: hashCode(phone, code),
    purpose,
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  return { ok: true, code };
}

export type OtpCheck = { ok: true } | { ok: false; error: string };

/** Verifies the latest OTP; consumes on success, counts attempts on failure. */
export async function checkOtp(phone: string, code: string, purpose = "login"): Promise<OtpCheck> {
  const db = getDb();
  if (!db) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const [row] = await db
    .select()
    .from(otpCodes)
    .where(
      and(
        eq(otpCodes.phone, phone),
        eq(otpCodes.purpose, purpose),
        isNull(otpCodes.consumedAt),
        gt(otpCodes.expiresAt, new Date())
      )
    )
    .orderBy(desc(otpCodes.createdAt))
    .limit(1);

  if (!row) return { ok: false, error: "OTP expired. Please request a new code" };

  if (row.attempts >= MAX_ATTEMPTS) {
    return { ok: false, error: "Too many incorrect attempts. Please request a new OTP" };
  }

  if (row.codeHash !== hashCode(phone, code)) {
    await db
      .update(otpCodes)
      .set({ attempts: row.attempts + 1 })
      .where(eq(otpCodes.id, row.id));
    return { ok: false, error: "Incorrect OTP" };
  }

  await db
    .update(otpCodes)
    .set({ consumedAt: new Date() })
    .where(eq(otpCodes.id, row.id));

  return { ok: true };
}
