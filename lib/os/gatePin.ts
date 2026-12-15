import { createHmac, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import { tokenSecret } from "./qr.ts";
import { todayIST } from "./membership.ts";

/**
 * Gate QR self check-in (member scans the gym's gate QR):
 *
 * - Every day a new 6-digit PIN is derived for the gym
 *   (HMAC of gymId + IST date — same value all day, different tomorrow).
 *   Only staff screens show it; nobody needs to invent or store it.
 * - The gate QR encodes `FGATE1.gymId.pin.window.signature` where window
 *   rotates every minute. The member app scans it, shows the PIN, the member
 *   types it back, and the server additionally requires the member's device
 *   location to be inside the gym geo-fence. A forwarded screenshot is dead
 *   after ~2 minutes and useless outside the gym premises.
 */

export const GATE_QR_WINDOW_SECONDS = 60;

function hmac(payload: string): string {
  return createHmac("sha256", tokenSecret()).update(payload).digest("base64url");
}

/** Deterministic daily PIN (6 digits) for a gym on an IST date (YYYY-MM-DD). */
export function deriveDailyPin(gymId: string, dateIST: string = todayIST()): string {
  const digest = createHmac("sha256", tokenSecret())
    .update(`gatepin:${gymId}:${dateIST}`)
    .digest();
  const n = digest.readUInt32BE(0) % 1000000;
  return String(n).padStart(6, "0");
}

export function gateQrWindow(nowSeconds: number = Math.floor(Date.now() / 1000)): number {
  return Math.floor(nowSeconds / GATE_QR_WINDOW_SECONDS);
}

export function gateQrSecondsLeft(nowSeconds: number = Math.floor(Date.now() / 1000)): number {
  return GATE_QR_WINDOW_SECONDS - (nowSeconds % GATE_QR_WINDOW_SECONDS);
}

export function createGateQrToken(
  gymId: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): string {
  const pin = deriveDailyPin(gymId);
  const payload = `FGATE1.${gymId}.${pin}.${gateQrWindow(nowSeconds)}`;
  return `${payload}.${hmac(payload)}`;
}

const dateOfWindow = (window: number): string => {
  const d = new Date(window * GATE_QR_WINDOW_SECONDS * 1000);
  // IST date of the window start (UTC+5:30, no DST).
  return new Date(d.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
};

export function verifyGateQrToken(
  token: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): { gymId: string; pin: string } | null {
  const parts = token.trim().split(".");
  if (parts.length !== 5) return null;
  const [prefix, gymId, pin, windowStr, signature] = parts;
  if (prefix !== "FGATE1" || !gymId || !/^\d{6}$/.test(pin) || !signature) return null;

  const expected = hmac(`${prefix}.${gymId}.${pin}.${windowStr}`);
  const given = Buffer.from(signature);
  const want = Buffer.from(expected);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;

  const window = Number(windowStr);
  const now = gateQrWindow(nowSeconds);
  if (window !== now && window !== now - 1) return null;

  // PIN must be the derived PIN for the token window's day.
  if (deriveDailyPin(gymId, dateOfWindow(window)) !== pin) return null;

  return { gymId, pin };
}

export type GateQrPayload = {
  pin: string;
  token: string;
  qrDataUrl: string;
  secondsLeft: number;
};

/** Everything the staff gate screen needs to display the rotating gate QR. */
export async function getGateQrPayload(gymId: string): Promise<GateQrPayload> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const token = createGateQrToken(gymId, nowSeconds);
  const qrDataUrl = await QRCode.toDataURL(token, { margin: 1, width: 280 });
  return {
    pin: deriveDailyPin(gymId),
    token,
    qrDataUrl,
    secondsLeft: gateQrSecondsLeft(nowSeconds),
  };
}
