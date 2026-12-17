/**
 * Pure Store module helpers (no DB / no Next.js imports) — safe to unit test.
 */
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function toNum(v: unknown, fallback = 0): number {
  if (v == null) return fallback;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function money(n: number): string {
  return round2(n).toFixed(2);
}

export function qty3(n: number): string {
  return (Math.round((n + Number.EPSILON) * 1000) / 1000).toFixed(3);
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Financial-year label (IST): 2026-27 for dates Apr 2026 – Mar 2027. */
export function fyLabel(now: Date = new Date()): { fy: string; startYear: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const y = Number(parts.find((p) => p.type === "year")?.value ?? "2026");
  const m = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const startYear = m >= 4 ? y : y - 1;
  return { fy: `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`, startYear };
}

/** Manager approval PIN storage format: scrypt$salt$hash. */
export function hashPin(pin: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pin, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPinHash(pin: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const [alg, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  try {
    const a = Buffer.from(hash, "hex");
    const b = scryptSync(pin, salt, 64);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Resolve a line's tax split for a GST-inclusive or GST-exclusive amount.
 * Returns taxable value and total tax (rounded to 2 decimals).
 */
export function splitGst(amount: number, gstPercent: number, taxInclusive: boolean): { taxable: number; tax: number; total: number } {
  const pct = Math.max(0, toNum(gstPercent, 0));
  const amt = round2(Math.max(0, toNum(amount, 0)));
  if (pct <= 0) return { taxable: amt, tax: 0, total: amt };
  if (taxInclusive) {
    const taxable = round2(amt / (1 + pct / 100));
    return { taxable, tax: round2(amt - taxable), total: amt };
  }
  const tax = round2((amt * pct) / 100);
  return { taxable: amt, tax, total: round2(amt + tax) };
}

/** Discount percentage of gross (0–100), safe for zero/negative inputs. */
export function discountPercent(gross: number, discount: number): number {
  if (!(gross > 0) || !(discount > 0)) return 0;
  return round2(clamp((discount / gross) * 100, 0, 100));
}
