import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Dynamic QR token (A1): HMAC-signed payload that rotates every
 * `windowSeconds` (owner-configurable in Settings, default 30).
 * Payload: memberId.gymId.window — reception verifies signature + window
 * (current window or the previous one, so scans near a boundary still work).
 * NOTE: create and verify MUST use the same windowSeconds for a gym.
 */

/** Shared HMAC secret for all QR tokens (member QR + gate QR). Server-only. */
export function tokenSecret(): string {
  const value = process.env.SESSION_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is required in production");
  }
  return "freak-os-dev-secret-change-me";
}

export const DEFAULT_QR_WINDOW_SECONDS = 30;

export function clampQrWindow(seconds?: number | null): number {
  const s = Math.round(seconds ?? DEFAULT_QR_WINDOW_SECONDS);
  if (!Number.isFinite(s)) return DEFAULT_QR_WINDOW_SECONDS;
  return Math.min(300, Math.max(15, s));
}

export function qrWindow(
  nowSeconds: number = Math.floor(Date.now() / 1000),
  windowSeconds: number = DEFAULT_QR_WINDOW_SECONDS
): number {
  return Math.floor(nowSeconds / clampQrWindow(windowSeconds));
}

export function qrSecondsLeft(windowSeconds: number = DEFAULT_QR_WINDOW_SECONDS): number {
  const w = clampQrWindow(windowSeconds);
  return w - (Math.floor(Date.now() / 1000) % w);
}

function sign(payload: string): string {
  return createHmac("sha256", tokenSecret()).update(payload).digest("base64url");
}

export function createQrToken(
  memberId: string,
  gymId: string,
  windowSeconds: number = DEFAULT_QR_WINDOW_SECONDS
): string {
  const payload = `${memberId}.${gymId}.${qrWindow(Math.floor(Date.now() / 1000), windowSeconds)}`;
  return `${payload}.${sign(payload)}`;
}

export type QrPayload = { memberId: string; gymId: string };

export function verifyQrToken(
  token: string,
  windowSeconds: number = DEFAULT_QR_WINDOW_SECONDS
): QrPayload | null {
  const parts = token.trim().split(".");
  if (parts.length !== 4) return null;
  const [memberId, gymId, windowStr, signature] = parts;
  if (!memberId || !gymId || !windowStr || !signature) return null;

  const expected = sign(`${memberId}.${gymId}.${windowStr}`);
  const given = Buffer.from(signature);
  const want = Buffer.from(expected);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;

  const window = Number(windowStr);
  const now = qrWindow(Math.floor(Date.now() / 1000), windowSeconds);
  if (window !== now && window !== now - 1) return null;

  return { memberId, gymId };
}
