"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  createBranch,
  updateGymSettings,
  type AttendanceMethods,
  type AttendanceConfig,
} from "@/lib/os/settings";

type Result = { ok: boolean; error?: string };

export async function updateSettingsAction(input: {
  name: string;
  gstNo?: string;
  address?: string;
  upiId?: string;
  upiQrUrl?: string;
  logoUrl?: string;
  phone?: string;
  email?: string;
  tagline?: string;
  holidays?: string;
  rules?: string;
  customFields?: string;
  autoBlockExpired?: boolean;
  currency?: string;
  geoLat?: number | null;
  geoLng?: number | null;
  geoRadiusM?: number;
  attendance?: AttendanceMethods;
  attendanceConfig?: AttendanceConfig;
}): Promise<Result> {
  const user = await requirePermission("settings.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const parsed = z
    .object({
      name: z.string().min(2, "Enter the gym name"),
      gstNo: z.string().optional(),
      address: z.string().optional(),
      upiId: z.string().max(120).optional(),
      upiQrUrl: z.string().max(500).optional(),
      logoUrl: z.string().max(500).optional(),
      phone: z.string().max(30).optional(),
      email: z.string().max(120).optional(),
      tagline: z.string().max(160).optional(),
      holidays: z.string().optional(),
      rules: z.string().optional(),
      customFields: z.string().optional(),
      autoBlockExpired: z.boolean().optional(),
      currency: z.string().regex(/^[A-Z]{3}$/).optional(),
      geoLat: z.number().min(-90).max(90).nullable().optional(),
      geoLng: z.number().min(-180).max(180).nullable().optional(),
      geoRadiusM: z.number().int().min(50).max(5000).optional(),
      attendance: z
        .object({
          qr: z.boolean(),
          manual: z.boolean(),
          biometric: z.boolean(),
          geoFence: z.boolean(),
          card: z.boolean(),
          pin: z.boolean(),
          gateQr: z.boolean(),
        })
        .optional(),
      attendanceConfig: z
        .object({
          qr: z.object({
            expirySeconds: z.number().int().min(15).max(300),
            oneTimeUse: z.boolean(),
          }),
          face: z.object({
            deviceSn: z.string().max(64),
            deviceName: z.string().max(64),
            duplicateMinutes: z.number().int().min(1).max(1440),
            autoRemoveExpired: z.boolean(),
          }),
          card: z.object({
            readerType: z.string().max(64),
            allowCardReplace: z.boolean(),
          }),
          pin: z.object({
            pinLength: z.number().int().min(4).max(6),
            maxAttempts: z.number().int().min(3).max(20),
          }),
        })
        .optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await updateGymSettings(user.gymId, parsed.data);
    revalidatePath("/owner/settings");
    return { ok: true };
  } catch {
    return { ok: false, error: "Settings could not be saved. Please try again" };
  }
}

export async function createBranchAction(input: {
  name: string;
  address?: string;
  monSat?: string;
  sun?: string;
}): Promise<Result> {
  const user = await requirePermission("settings.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const parsed = z
    .object({
      name: z.string().min(2, "Enter the branch name"),
      address: z.string().optional(),
      monSat: z.string().optional(),
      sun: z.string().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createBranch(user.gymId, parsed.data);
    revalidatePath("/owner/settings");
    return { ok: true };
  } catch {
    return { ok: false, error: "Branch could not be saved. Please try again" };
  }
}

const websiteSectionSchema = z.object({
  heading: z.string().max(200),
  subheading: z.string().max(500),
  cta: z.string().max(80),
  // URL path, or a resized data URL uploaded from the CMS editor.
  image: z.string().max(800_000),
});

/** Persist Website CMS sections (owner/staff, settings.manage equivalent via staff guard). */
export async function saveWebsiteSectionsAction(input: {
  sections: Record<string, { heading: string; subheading: string; cta: string; image: string }>;
}): Promise<Result> {
  const user = await requirePermission("settings.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const parsed = z
    .object({ sections: z.record(z.string(), websiteSectionSchema) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid website sections" };

  try {
    const { updateWebsiteSections } = await import("@/lib/os/settings");
    await updateWebsiteSections(
      user.gymId,
      parsed.data.sections as Parameters<typeof updateWebsiteSections>[1]
    );
    revalidatePath("/owner/website");
    revalidatePath("/");
    return { ok: true };
  } catch {
    return { ok: false, error: "Website sections could not be saved. Please try again" };
  }
}
