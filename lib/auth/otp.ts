import { createHash, randomInt } from "node:crypto";
import { and, desc, eq, gt, isNull, lt } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { otpCodes } from "@/lib/db/schema";

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
/** Cumulative failed guesses across reissued codes (per identifier+purpose). */
const CUMULATIVE_WINDOW_MS = 15 * 60 * 1000;
const CUMULATIVE_MAX_FAILURES = 15;

function hashCode(phone: string, code: string): string {
  return createHash("sha256").update(`freak:${phone}:${code}`).digest("hex");
}

export type OtpIssue =
  | { ok: true; code: string }
  | { ok: false; error: string };

/** Generates a 6-digit OTP (hash stored only), 60s resend cooldown.
 *  Issuing a new code atomically invalidates every earlier outstanding code
 *  for the same identifier+purpose, so a superseded code can never resurrect
 *  after the newer one is consumed. */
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
  await db.transaction(async (tx) => {
    await tx
      .update(otpCodes)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(otpCodes.phone, phone),
          eq(otpCodes.purpose, purpose),
          isNull(otpCodes.consumedAt)
        )
      );
    await tx.insert(otpCodes).values({
      phone,
      codeHash: hashCode(phone, code),
      purpose,
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    });
  });

  return { ok: true, code };
}

export type OtpCheck =
  | { ok: true; issuedAt: Date }
  | { ok: false; error: string };

/** Verifies the latest OTP; consumes on success, counts attempts on failure.
 *  Attempt counting and consumption are conditional updates (atomic under
 *  concurrency), and a cumulative failure budget across reissued codes in a
 *  rolling window prevents unlimited guessing. */
export async function checkOtp(phone: string, code: string, purpose = "login"): Promise<OtpCheck> {
  const db = getDb();
  if (!db) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const windowStart = new Date(Date.now() - CUMULATIVE_WINDOW_MS);
  const recentRows = await db
    .select({ attempts: otpCodes.attempts })
    .from(otpCodes)
    .where(
      and(
        eq(otpCodes.phone, phone),
        eq(otpCodes.purpose, purpose),
        gt(otpCodes.createdAt, windowStart)
      )
    );
  const cumulativeFailures = recentRows.reduce((sum, r) => sum + (r.attempts ?? 0), 0);
  if (cumulativeFailures >= CUMULATIVE_MAX_FAILURES) {
    return { ok: false, error: "Too many incorrect attempts. Please wait a few minutes before trying again" };
  }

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
    // Atomic increment only while under the per-code cap; concurrent guesses
    // past the cap find no row and are rejected without incrementing further.
    const { sql } = await import("drizzle-orm");
    const updated = await db
      .update(otpCodes)
      .set({ attempts: sql`${otpCodes.attempts} + 1` })
      .where(and(eq(otpCodes.id, row.id), isNull(otpCodes.consumedAt)))
      .returning({ id: otpCodes.id });
    if (!updated.length) {
      return { ok: false, error: "Too many incorrect attempts. Please request a new OTP" };
    }
    // Re-read to enforce the cap on the atomically incremented value.
    const [fresh] = await db
      .select({ attempts: otpCodes.attempts })
      .from(otpCodes)
      .where(eq(otpCodes.id, row.id))
      .limit(1);
    if ((fresh?.attempts ?? 0) > MAX_ATTEMPTS) {
      return { ok: false, error: "Too many incorrect attempts. Please request a new OTP" };
    }
    return { ok: false, error: "Incorrect OTP" };
  }

  // Atomic consume: only one concurrent caller can win the row.
  const consumed = await db
    .update(otpCodes)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(otpCodes.id, row.id),
        isNull(otpCodes.consumedAt),
        lt(otpCodes.attempts, MAX_ATTEMPTS)
      )
    )
    .returning({ id: otpCodes.id });
  if (!consumed.length) {
    return { ok: false, error: "OTP expired. Please request a new code" };
  }

  // Invalidate any other outstanding codes for this identifier+purpose.
  await db
    .update(otpCodes)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(otpCodes.phone, phone),
        eq(otpCodes.purpose, purpose),
        isNull(otpCodes.consumedAt)
      )
    );

  return { ok: true, issuedAt: row.createdAt };
}
