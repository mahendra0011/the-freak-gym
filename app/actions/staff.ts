"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { auditLogs } from "@/lib/db/schema";
import { createStaff, setStaffActive, updateStaff, type StaffProfileMeta } from "@/lib/os/staff";
import {
  addCertification,
  addStaffDocument,
  nextEmployeeId,
  saveEmploymentMeta,
  savePayrollSettings,
  saveTrainerProfile,
} from "@/lib/os/staff-hr";
import type { AccessLevel, StaffPreset } from "@/lib/auth/permissions";

const profileSchema = z
  .object({
    joiningDate: z.string().optional(),
    bloodGroup: z.string().optional(),
    address: z.string().optional(),
    shift: z.string().optional(),
    shiftStart: z.string().optional(),
    shiftEnd: z.string().optional(),
    employmentType: z.string().optional(),
    weeklyOff: z.string().optional(),
    salaryType: z.string().optional(),
    perSessionRate: z.coerce.number().min(0).optional(),
    commissionPercent: z.coerce.number().min(0).max(100).optional(),
    overtimeRate: z.coerce.number().min(0).optional(),
    bankOrUpi: z.string().optional(),
    emergencyName: z.string().optional(),
    emergencyPhone: z.string().optional(),
    emergencyRelation: z.string().optional(),
    specialization: z.string().optional(),
    experienceYears: z.coerce.number().min(0).optional(),
    certifications: z.string().optional(),
    certExpiry: z.string().optional(),
    maxCapacity: z.coerce.number().int().min(1).optional(),
    docType: z.string().optional(),
    docNumber: z.string().optional(),
    docUrl: z.string().optional(),
    selectedSections: z.array(z.string()).optional(),
  })
  .optional();

async function writeStaffAudit(
  gymId: string,
  actorId: string,
  action: string,
  entityId?: string,
  afterJson?: unknown
) {
  await withTenant(gymId, async (tx) => {
    await tx.insert(auditLogs).values({
      gymId,
      actorId,
      action,
      entity: "staff",
      entityId: entityId ?? null,
      afterJson: afterJson ?? null,
    });
  }).catch(() => {});
}

/** "Bank A/C + IFSC" or a UPI id, as typed in the combined form field. */
function splitBankOrUpi(value?: string): { bankAccount?: string; ifsc?: string; upiId?: string } {
  const v = (value ?? "").trim();
  if (!v) return {};
  if (v.includes("@")) return { upiId: v };
  const m = v.match(/^(.*?)[\s,/-]*([A-Z]{4}0[A-Z0-9]{6})$/i);
  if (m) return { bankAccount: m[1].replace(/\s+/g, ""), ifsc: m[2].toUpperCase() };
  return { bankAccount: v.replace(/\s+/g, "") };
}

/** Strip sensitive fields before they reach the plaintext salary_json blob. */
function safeProfile(profile: StaffProfileMeta | undefined): StaffProfileMeta | undefined {
  if (!profile) return undefined;
  const { bankOrUpi, docNumber, docUrl, ...rest } = profile;
  void bankOrUpi;
  void docNumber;
  void docUrl;
  return rest;
}

/**
 * Mirrors the Add/Edit Staff drawer into the HR tables: payroll settings
 * (bank/UPI encrypted), employment meta, trainer profile, documents and
 * certifications. Inserts are de-duplicated in the DAL.
 */
async function syncStaffHr(
  gymId: string,
  staffId: string,
  actorId: string,
  input: {
    preset: string;
    salaryAmount?: number;
    revenueVisible: boolean;
    profile?: StaffProfileMeta;
    employeeId?: string;
  }
): Promise<void> {
  const p = input.profile ?? {};
  const split = splitBankOrUpi(p.bankOrUpi);
  await savePayrollSettings(gymId, staffId, {
    salaryType: p.salaryType ?? "fixed",
    monthlySalary: input.salaryAmount,
    perSessionRate: p.perSessionRate ?? 0,
    commissionPercent: p.commissionPercent ?? 0,
    productCommissionPercent: 0,
    overtimeRate: p.overtimeRate ?? 0,
    lateDeductionPerHour: 0,
    paymentMode: split.upiId ? "upi" : split.bankAccount ? "bank" : "",
    bankAccount: split.bankAccount,
    ifsc: split.ifsc,
    upiId: split.upiId,
    canViewRevenue: input.revenueVisible,
  });
  await saveEmploymentMeta(gymId, staffId, {
    employeeId: input.employeeId,
    joiningDate: p.joiningDate,
    employmentType: p.employmentType,
    weeklyOff: p.weeklyOff ? [p.weeklyOff] : undefined,
  });
  if (input.preset === "trainer") {
    await saveTrainerProfile(gymId, staffId, {
      specializations: (p.specialization ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      experienceYears: p.experienceYears ?? 0,
      capacity: p.maxCapacity ?? 25,
      showOnApp: true,
    });
  }
  if (p.docType || p.docNumber || p.docUrl) {
    await addStaffDocument(gymId, {
      staffId,
      docType: p.docType ?? "other",
      number: p.docNumber,
      fileUrl: p.docUrl,
      uploadedBy: actorId,
    });
  }
  if (p.certifications) {
    await addCertification(gymId, {
      staffId,
      name: p.certifications,
      expiryDate: p.certExpiry,
    });
  }
}

export async function createStaffAction(input: {
  name: string;
  phone: string;
  email?: string;
  gender?: string;
  dob?: string;
  preset: string;
  accessLevel: string;
  revenueVisible: boolean;
  salaryAmount?: number;
  storeDiscountLimit?: number;
  profile?: StaffProfileMeta;
}): Promise<{ ok: boolean; error?: string }> {
  const user = await requirePermission("staff.manage");
  if (user.role !== "owner") return { ok: false, error: "Only the owner can create staff" };
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const parsed = z
    .object({
      name: z.string().min(2, "Enter your name"),
      phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
      email: z.union([z.string().email("Enter a valid email"), z.literal("")]).optional(),
      gender: z.string().optional(),
      dob: z.string().optional(),
      preset: z.enum(["manager", "trainer", "receptionist", "accountant"]),
      accessLevel: z.enum(["full", "add_only", "edit_only", "no_delete"]),
      revenueVisible: z.boolean(),
      salaryAmount: z.preprocess(
        (v) => (v === "" || v == null || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
        z.coerce.number().min(0).optional()
      ),
      storeDiscountLimit: z.preprocess(
        (v) => (v === "" || v == null || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
        z.coerce.number().min(0).max(100).optional()
      ),
      profile: profileSchema,
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  try {
    const created = await createStaff(user.gymId, {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      gender: parsed.data.gender,
      dob: parsed.data.dob,
      preset: parsed.data.preset as StaffPreset,
      accessLevel: parsed.data.accessLevel as AccessLevel,
      revenueVisible: parsed.data.revenueVisible,
      salaryAmount: parsed.data.salaryAmount,
      storeDiscountLimit: parsed.data.storeDiscountLimit,
      profile: safeProfile(parsed.data.profile),
    });
    await syncStaffHr(user.gymId, created.id, user.id, {
      preset: parsed.data.preset,
      salaryAmount: parsed.data.salaryAmount,
      revenueVisible: parsed.data.revenueVisible,
      profile: parsed.data.profile,
      employeeId: await nextEmployeeId(user.gymId),
    });
    await writeStaffAudit(user.gymId, user.id, `added staff ${parsed.data.name}`, created.id, {
      preset: parsed.data.preset,
      accessLevel: parsed.data.accessLevel,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Staff could not be saved. Please try again",
    };
  }
}

/** Edit staff details — owner only, same fields as create. */
export async function updateStaffAction(input: {
  staffId: string;
  name: string;
  phone: string;
  email?: string;
  gender?: string;
  dob?: string;
  preset: string;
  accessLevel: string;
  revenueVisible: boolean;
  salaryAmount?: number;
  storeDiscountLimit?: number;
  profile?: StaffProfileMeta;
}): Promise<{ ok: boolean; error?: string }> {
  const user = await requirePermission("staff.manage");
  if (user.role !== "owner") return { ok: false, error: "Only the owner can edit staff" };
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const parsed = z
    .object({
      staffId: z.string().uuid("Invalid staff member"),
      name: z.string().min(2, "Enter your name"),
      phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
      email: z.union([z.string().email("Enter a valid email"), z.literal("")]).optional(),
      gender: z.string().optional(),
      dob: z.string().optional(),
      preset: z.enum(["manager", "trainer", "receptionist", "accountant"]),
      accessLevel: z.enum(["full", "add_only", "edit_only", "no_delete"]),
      revenueVisible: z.boolean(),
      salaryAmount: z.preprocess(
        (v) => (v === "" || v == null || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
        z.coerce.number().min(0).optional()
      ),
      storeDiscountLimit: z.preprocess(
        (v) => (v === "" || v == null || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
        z.coerce.number().min(0).max(100).optional()
      ),
      profile: profileSchema,
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  try {
    await updateStaff(user.gymId, parsed.data.staffId, {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      gender: parsed.data.gender,
      dob: parsed.data.dob,
      preset: parsed.data.preset as StaffPreset,
      accessLevel: parsed.data.accessLevel as AccessLevel,
      revenueVisible: parsed.data.revenueVisible,
      salaryAmount: parsed.data.salaryAmount,
      storeDiscountLimit: parsed.data.storeDiscountLimit,
      profile: safeProfile(parsed.data.profile),
    });
    await syncStaffHr(user.gymId, parsed.data.staffId, user.id, {
      preset: parsed.data.preset,
      salaryAmount: parsed.data.salaryAmount,
      revenueVisible: parsed.data.revenueVisible,
      profile: parsed.data.profile,
    });
    await writeStaffAudit(user.gymId, user.id, `updated staff ${parsed.data.name}`, parsed.data.staffId, {
      preset: parsed.data.preset,
      accessLevel: parsed.data.accessLevel,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Staff could not be updated. Please try again",
    };
  }
}

/** Activate/deactivate a staff login — owner only. */
export async function setStaffActiveAction(staffId: string, active: boolean): Promise<{ ok: boolean; error?: string }> {
  const user = await requirePermission("staff.manage");
  if (user.role !== "owner") return { ok: false, error: "Only the owner can manage staff access" };
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const parsed = z
    .object({ staffId: z.string().uuid("Invalid staff member"), active: z.boolean() })
    .safeParse({ staffId, active });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await setStaffActive(user.gymId, parsed.data.staffId, parsed.data.active);
    await writeStaffAudit(
      user.gymId,
      user.id,
      parsed.data.active ? "reactivated staff" : "deactivated staff",
      parsed.data.staffId
    );
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not update staff access",
    };
  }
}
