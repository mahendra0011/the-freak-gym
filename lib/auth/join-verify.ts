/**
 * Short-lived proof that a join applicant verified their phone OTP.
 * HMAC-signed token (no DB row) — bound to the phone number and an expiry.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const TTL_MS = 30 * 60 * 1000;

function secret(): string {
  return process.env.SESSION_SECRET || process.env.AUTH_SECRET || "freak-join-dev-secret";
}

function sign(phone: string, exp: number): string {
  return createHmac("sha256", secret()).update(`join-verify:${phone}:${exp}`).digest("base64url");
}

export function createJoinVerifyToken(phone: string): string {
  const exp = Date.now() + TTL_MS;
  return `${exp}.${sign(phone, exp)}`;
}

export function verifyJoinVerifyToken(phone: string, token: string | undefined | null): boolean {
  if (!token) return false;
  const [expRaw, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!exp || !sig || !Number.isFinite(exp) || exp < Date.now()) return false;
  const expected = sign(phone, exp);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
