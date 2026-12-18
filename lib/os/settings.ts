import { unstable_cache, revalidateTag } from "next/cache";
import { asc, eq } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { branches, gyms } from "@/lib/db/schema";
import {
  normalizeAttendanceMethods,
  normalizeAttendanceConfig,
  type AttendanceMethods,
  type AttendanceConfig,
} from "./attendanceSettings";

export {
  normalizeAttendanceMethods,
  normalizeAttendanceConfig,
  DEFAULT_ATTENDANCE_METHODS,
  DEFAULT_ATTENDANCE_CONFIG,
} from "./attendanceSettings";
export type { AttendanceMethods, AttendanceConfig } from "./attendanceSettings";

export type GymSettings = {
  id: string;
  name: string;
  gstNo: string | null;
  address: string | null;
  timezone: string;
  plan: string;
  holidays: string;
  rules: string;
  customDefs: string[];
  autoBlockExpired: boolean;
  currency: string;
  upiId: string;
  upiQrUrl: string;
  logoUrl: string;
  phone: string;
  email: string;
  tagline: string;
  /** Gym premises location for the attendance geo-fence (null = not set). */
  geoLat: number | null;
  geoLng: number | null;
  geoRadiusM: number;
  /** Which attendance methods this gym allows (owner-selected in Settings). */
  attendance: AttendanceMethods;
  /** Per-method config fields the owner filled in Settings. */
  attendanceConfig: AttendanceConfig;
};

export function gymCodeOf(id: string): string {
  return id.replace(/-/g, "").slice(0, 8).toUpperCase();
}

export type BranchRow = {
  id: string;
  name: string;
  address: string | null;
  hoursJson: unknown;
};

export async function getGymSettings(gymId: string): Promise<GymSettings | null> {
  return withTenant(gymId, async (tx) => {
    const [gym] = await tx.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
    if (!gym) return null;
    const branding = (gym.brandingJson ?? {}) as Record<string, unknown>;
    return {
      id: gym.id,
      name: gym.name,
      gstNo: gym.gstNo,
      address: gym.address,
      timezone: gym.timezone,
      plan: gym.plan,
      holidays: typeof branding.holidays === "string" ? branding.holidays : "",
      rules: typeof branding.rules === "string" ? branding.rules : "",
      customDefs: Array.isArray(branding.customFields)
        ? (branding.customFields as string[])
        : [],
      autoBlockExpired: branding.autoBlockExpired === true,
      currency: typeof branding.currency === "string" && branding.currency.trim() ? branding.currency.trim().toUpperCase() : "INR",
      upiId: typeof branding.upiId === "string" && branding.upiId.trim() ? branding.upiId : "anshulprajapati581@uboi",
      upiQrUrl: typeof branding.upiQrUrl === "string" && branding.upiQrUrl.trim() ? branding.upiQrUrl : "/images/gym-upi-qr.jpg",
      logoUrl: typeof branding.logoUrl === "string" ? branding.logoUrl : "",
      phone: typeof branding.phone === "string" ? branding.phone : "",
      email: typeof branding.email === "string" ? branding.email : "",
      tagline: typeof branding.tagline === "string" ? branding.tagline : "",
      geoLat:
        typeof branding.geoLat === "number" && Number.isFinite(branding.geoLat) && Math.abs(branding.geoLat) <= 90
          ? branding.geoLat
          : null,
      geoLng:
        typeof branding.geoLng === "number" && Number.isFinite(branding.geoLng) && Math.abs(branding.geoLng) <= 180
          ? branding.geoLng
          : null,
      geoRadiusM:
        typeof branding.geoRadiusM === "number" && Number.isFinite(branding.geoRadiusM)
          ? Math.min(5000, Math.max(50, Math.round(branding.geoRadiusM)))
          : 250,
      attendance: normalizeAttendanceMethods(branding.attendanceMethods),
      attendanceConfig: normalizeAttendanceConfig(branding.attendanceConfig),
    };
  });
}

export async function updateGymSettings(
  gymId: string,
  input: { name: string; gstNo?: string; address?: string; upiId?: string; upiQrUrl?: string; logoUrl?: string; phone?: string; email?: string; tagline?: string; holidays?: string; rules?: string; customFields?: string; autoBlockExpired?: boolean; currency?: string; geoLat?: number | null; geoLng?: number | null; geoRadiusM?: number; attendance?: AttendanceMethods; attendanceConfig?: AttendanceConfig }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ brandingJson: gyms.brandingJson })
      .from(gyms)
      .where(eq(gyms.id, gymId))
      .limit(1);
    const branding = {
      ...((existing?.brandingJson ?? {}) as Record<string, unknown>),
      holidays: input.holidays?.trim() ?? "",
      rules: input.rules?.trim() ?? "",
      customFields: (input.customFields ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      autoBlockExpired: input.autoBlockExpired === true,
      currency: (input.currency?.trim().toUpperCase() || "INR").slice(0, 3),
      upiId: input.upiId?.trim() ?? (typeof ((existing?.brandingJson ?? {}) as Record<string, unknown>).upiId === "string" ? (((existing?.brandingJson ?? {}) as Record<string, unknown>).upiId as string) : ""),
      upiQrUrl: input.upiQrUrl?.trim() ?? (typeof ((existing?.brandingJson ?? {}) as Record<string, unknown>).upiQrUrl === "string" ? (((existing?.brandingJson ?? {}) as Record<string, unknown>).upiQrUrl as string) : ""),
      logoUrl: input.logoUrl?.trim() ?? (typeof ((existing?.brandingJson ?? {}) as Record<string, unknown>).logoUrl === "string" ? (((existing?.brandingJson ?? {}) as Record<string, unknown>).logoUrl as string) : ""),
      phone: input.phone?.trim() ?? (typeof ((existing?.brandingJson ?? {}) as Record<string, unknown>).phone === "string" ? (((existing?.brandingJson ?? {}) as Record<string, unknown>).phone as string) : ""),
      email: input.email?.trim() ?? (typeof ((existing?.brandingJson ?? {}) as Record<string, unknown>).email === "string" ? (((existing?.brandingJson ?? {}) as Record<string, unknown>).email as string) : ""),
      tagline: input.tagline?.trim() ?? (typeof ((existing?.brandingJson ?? {}) as Record<string, unknown>).tagline === "string" ? (((existing?.brandingJson ?? {}) as Record<string, unknown>).tagline as string) : ""),
      geoLat:
        typeof input.geoLat === "number" && Number.isFinite(input.geoLat) && Math.abs(input.geoLat) <= 90
          ? input.geoLat
          : null,
      geoLng:
        typeof input.geoLng === "number" && Number.isFinite(input.geoLng) && Math.abs(input.geoLng) <= 180
          ? input.geoLng
          : null,
      geoRadiusM:
        typeof input.geoRadiusM === "number" && Number.isFinite(input.geoRadiusM)
          ? Math.min(5000, Math.max(50, Math.round(input.geoRadiusM)))
          : 250,
      attendanceMethods: input.attendance
        ? normalizeAttendanceMethods(input.attendance)
        : normalizeAttendanceMethods(((existing?.brandingJson ?? {}) as Record<string, unknown>).attendanceMethods),
      attendanceConfig: input.attendanceConfig
        ? normalizeAttendanceConfig(input.attendanceConfig)
        : normalizeAttendanceConfig(((existing?.brandingJson ?? {}) as Record<string, unknown>).attendanceConfig),
    };

    await tx
      .update(gyms)
      .set({
        name: input.name.trim(),
        gstNo: input.gstNo?.trim() || null,
        address: input.address?.trim() || null,
        brandingJson: branding,
      })
      .where(eq(gyms.id, gymId));
  });
}

export async function listBranches(gymId: string): Promise<BranchRow[]> {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: branches.id,
        name: branches.name,
        address: branches.address,
        hoursJson: branches.hoursJson,
      })
      .from(branches)
      .orderBy(asc(branches.createdAt));
  });
}

export async function createBranch(
  gymId: string,
  input: { name: string; address?: string; monSat?: string; sun?: string }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(branches)
      .values({
        gymId,
        name: input.name.trim(),
        address: input.address?.trim() || null,
        hoursJson: {
          monSat: input.monSat?.trim() || null,
          sun: input.sun?.trim() || null,
        },
      })
      .returning({ id: branches.id });
    return { id: row.id };
  });
}

/* ------------------------------------------------------------------ */
/* Website CMS sections (persisted in gyms.brandingJson.website)       */
/* ------------------------------------------------------------------ */

export type WebsiteSectionKey =
  | "Hero"
  | "About"
  | "Programs"
  | "Trainers"
  | "Gallery"
  | "Reels"
  | "Download App"
  | "Contact";

export type WebsiteSection = { heading: string; subheading: string; cta: string; image: string };
export type WebsiteSections = Record<WebsiteSectionKey, WebsiteSection>;

const SECTION_KEYS: WebsiteSectionKey[] = [
  "Hero", "About", "Programs", "Trainers", "Gallery", "Reels", "Download App", "Contact",
];

function normalizeSections(raw: unknown): Partial<WebsiteSections> {
  if (!raw || typeof raw !== "object") return {};
  const out: Partial<WebsiteSections> = {};
  for (const key of SECTION_KEYS) {
    const v = (raw as Record<string, unknown>)[key];
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      out[key] = {
        heading: typeof o.heading === "string" ? o.heading.slice(0, 200) : "",
        subheading: typeof o.subheading === "string" ? o.subheading.slice(0, 500) : "",
        cta: typeof o.cta === "string" ? o.cta.slice(0, 80) : "",
        image:
          typeof o.image === "string" && !o.image.startsWith("blob:")
            ? o.image.slice(0, 500)
            : "",
      };
    }
  }
  return out;
}

export async function getWebsiteSections(gymId: string): Promise<Partial<WebsiteSections>> {
  return withTenant(gymId, async (tx) => {
    const [gym] = await tx
      .select({ brandingJson: gyms.brandingJson })
      .from(gyms)
      .where(eq(gyms.id, gymId))
      .limit(1);
    const branding = (gym?.brandingJson ?? {}) as Record<string, unknown>;
    return normalizeSections(branding.website);
  });
}

/** Public-site lookup (no tenant): first gym's Hero heading override, if any. */
export async function getPublicHeroHeading(): Promise<string | null> {
  const sections = await getPublicWebsiteSections();
  const heading = sections.Hero?.heading?.trim();
  return heading ? heading : null;
}

/** Public-site lookup (no tenant): the oldest gym's CMS sections — the same
 *  deterministic convention getPublicPlans uses, so the choice never depends
 *  on undefined row order. Single-gym deployments are unaffected. */
export const WEBSITE_SECTIONS_TAG = "public-website-sections";

// Called from the root layout on EVERY page render. Cached so each navigation
// doesn't pay a cross-region DB round-trip before any HTML can stream.
const getCachedPublicWebsiteSections = unstable_cache(
  async (): Promise<Partial<WebsiteSections>> => {
    const { getDb } = await import("@/lib/db/client");
    const db = getDb();
    if (!db) return {};
    try {
      const [gym] = await db
        .select({ brandingJson: gyms.brandingJson })
        .from(gyms)
        .orderBy(asc(gyms.createdAt))
        .limit(1);
      const branding = (gym?.brandingJson ?? {}) as Record<string, unknown>;
      return normalizeSections(branding.website);
    } catch {
      return {};
    }
  },
  ["public-website-sections"],
  { revalidate: 300, tags: [WEBSITE_SECTIONS_TAG] }
);

export async function getPublicWebsiteSections(): Promise<Partial<WebsiteSections>> {
  return getCachedPublicWebsiteSections();
}

export async function updateWebsiteSections(
  gymId: string,
  sections: Partial<WebsiteSections>
): Promise<void> {
  const clean = normalizeSections(sections);
  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ brandingJson: gyms.brandingJson })
      .from(gyms)
      .where(eq(gyms.id, gymId))
      .limit(1);
    const branding = {
      ...((existing?.brandingJson ?? {}) as Record<string, unknown>),
      website: clean,
    };
    await tx.update(gyms).set({ brandingJson: branding }).where(eq(gyms.id, gymId));
  });
  // Expire immediately so the owner sees the new copy on the next page load.
  revalidateTag(WEBSITE_SECTIONS_TAG, { expire: 0 });
}
