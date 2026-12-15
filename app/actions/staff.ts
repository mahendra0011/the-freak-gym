"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { createStaff, setStaffActive, updateStaff } from "@/lib/os/staff";
import type { AccessLevel, StaffPreset } from "@/lib/auth/permissions";

export async function createStaffAction(input: {
  name: string;
  phone: string;
  email?: string;
  preset: string;
  accessLevel: string;
  revenueVisible: boolean;
  salaryAmount?: number;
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
      preset: z.enum(["manager", "trainer", "receptionist", "accountant"]),
      accessLevel: z.enum(["full", "add_only", "edit_only", "no_delete"]),
      revenueVisible: z.boolean(),
      salaryAmount: z.preprocess(
        (v) => (v === "" || v == null || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
        z.coerce.number().min(0).optional()
      ),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  try {
    await createStaff(user.gymId, {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      preset: parsed.data.preset as StaffPreset,
      accessLevel: parsed.data.accessLevel as AccessLevel,
      revenueVisible: parsed.data.revenueVisible,
      salaryAmount: parsed.data.salaryAmount,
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
  preset: string;
  accessLevel: string;
  revenueVisible: boolean;
  salaryAmount?: number;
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
      preset: z.enum(["manager", "trainer", "receptionist", "accountant"]),
      accessLevel: z.enum(["full", "add_only", "edit_only", "no_delete"]),
      revenueVisible: z.boolean(),
      salaryAmount: z.preprocess(
        (v) => (v === "" || v == null || (typeof v === "number" && Number.isNaN(v)) ? undefined : v),
        z.coerce.number().min(0).optional()
      ),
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
      preset: parsed.data.preset as StaffPreset,
      accessLevel: parsed.data.accessLevel as AccessLevel,
      revenueVisible: parsed.data.revenueVisible,
      salaryAmount: parsed.data.salaryAmount,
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
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not update staff access",
    };
  }
}
