import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Dynamic QR token (A1): HMAC-signed payload that rotates every 30 seconds.
 * Payload: memberId.gymId.window — reception verifies signature + window
 * (current window or the previous one, so scans near a boundary still work).
 */

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is required in production");
  }
  return "freak-os-dev-secret-change-me";
}

const WINDOW_SECONDS = 30;

export function qrWindow(nowSeconds: number = Math.floor(Date.now() / 1000)): number {
  return Math.floor(nowSeconds / WINDOW_SECONDS);
}

export function qrSecondsLeft(): number {
  return WINDOW_SECONDS - (Math.floor(Date.now() / 1000) % WINDOW_SECONDS);
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function createQrToken(memberId: string, gymId: string): string {
  const payload = `${memberId}.${gymId}.${qrWindow()}`;
  return `${payload}.${sign(payload)}`;
}

export type QrPayload = { memberId: string; gymId: string };

export function verifyQrToken(token: string): QrPayload | null {
  const parts = token.trim().split(".");
  if (parts.length !== 4) return null;
  const [memberId, gymId, windowStr, signature] = parts;
  if (!memberId || !gymId || !windowStr || !signature) return null;

  const expected = sign(`${memberId}.${gymId}.${windowStr}`);
  const given = Buffer.from(signature);
  const want = Buffer.from(expected);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;

  const window = Number(windowStr);
  const now = qrWindow();
  if (window !== now && window !== now - 1) return null;

  return { memberId, gymId };
}
