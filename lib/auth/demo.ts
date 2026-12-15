/** Seeded demo account identities (scripts/seed.mjs). Pure module so the
 *  demo-email guard is unit-testable without Next.js request APIs. */
export const DEMO_EMAIL = "demo@thefreakgym.in";
export const DEMO_OWNER_EMAIL = "demo-owner@thefreakgym.in";

/** Seeded demo accounts must never authenticate through normal password
 *  login when demo login is disabled (production default). */
export function isDemoAccountEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.trim().toLowerCase();
  return (
    e === DEMO_EMAIL ||
    e === DEMO_OWNER_EMAIL ||
    /^member\d+@thefreakgym\.in$/.test(e)
  );
}
