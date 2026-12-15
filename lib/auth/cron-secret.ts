import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Fail-closed CRON_SECRET check with constant-time comparison.
 * Returns "unconfigured" when the server has no (non-empty) secret so callers
 * can respond 503 instead of ever comparing against an empty string.
 */
export function checkCronSecret(
  provided: string | null
): "ok" | "unauthorized" | "unconfigured" {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return "unconfigured";
  if (!provided) return "unauthorized";
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b) ? "ok" : "unauthorized";
}
