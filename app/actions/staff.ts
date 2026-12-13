"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { createStaff } from "@/lib/os/staff";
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
  const user = await requireStaff();
  if (user.role !== "owner") return { ok: false, error: "Sirf owner staff bana sakta hai" };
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
      salaryAmount: z.coerce.number().min(0).optional(),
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
