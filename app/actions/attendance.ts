"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  AttendanceError,
  checkInMember,
  checkOutMember,
} from "@/lib/os/attendance";

const idSchema = z.string().uuid("Invalid ID");

type Result = { ok: boolean; error?: string };

export async function manualCheckInAction(memberId: string): Promise<Result> {
  const user = await requirePermission("attendance.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) {
    return { ok: false, error: "Database is not configured yet. Please try again later." };
  }

  const parsed = idSchema.safeParse(memberId);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const { getGymSettings } = await import("@/lib/os/settings");
    const settings = await getGymSettings(user.gymId);
    if (settings && !settings.attendance.manual) {
      return { ok: false, error: "Manual check-in is turned off in Settings. Use QR check-in." };
    }
    await checkInMember(user.gymId, parsed.data, user.id);
    revalidatePath("/owner/attendance");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof AttendanceError
          ? error.message
          : "Check-in failed. Please try again",
    };
  }
}

export async function checkOutAction(attendanceId: string): Promise<Result> {
  const user = await requirePermission("attendance.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) {
    return { ok: false, error: "Database is not configured yet. Please try again later." };
  }

  const parsed = idSchema.safeParse(attendanceId);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await checkOutMember(user.gymId, parsed.data);
    revalidatePath("/owner/attendance");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof AttendanceError
          ? error.message
          : "Check-out failed. Please try again",
    };
  }
}
