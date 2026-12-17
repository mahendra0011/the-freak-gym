"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  bookClass,
  cancelBooking,
  ClassError,
  completePtSession,
  createClass,
  createPtPack,
} from "@/lib/os/classes";

type Result = { ok: boolean; error?: string; status?: string };

async function guard() {
  const user = await requirePermission("training.assign");
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet. Please try again later." } as const;
  return { gymId: user.gymId } as const;
}

export async function createClassAction(input: {
  title: string;
  days: string;
  time: string;
  capacity: number;
  room?: string;
  level?: string;
}): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      title: z.string().min(2, "Enter the class name"),
      days: z.string().min(1, "Enter days (Mon,Wed,Fri)"),
      time: z.string().min(1, "Enter time (18:00)"),
      capacity: z.coerce.number().int().min(1).max(200),
      room: z.string().optional(),
      level: z.string().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createClass(g.gymId, parsed.data);
    revalidatePath("/owner/classes");
    return { ok: true };
  } catch {
    return { ok: false, error: "Class could not be saved. Please try again" };
  }
}

export async function bookClassAction(input: {
  classId: string;
  memberId: string;
  date: string;
}): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      classId: z.string().uuid("Please select a class"),
      memberId: z.string().uuid("Please select a member"),
      date: z.string().min(10, "Select a date"),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const res = await bookClass(
      g.gymId,
      parsed.data.classId,
      parsed.data.memberId,
      parsed.data.date
    );
    revalidatePath("/owner/classes");
    return { ok: true, status: res.status };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof ClassError ? error.message : "Booking failed. Please try again",
    };
  }
}

export async function bookClassForSelfAction(
  classId: string,
  date: string
): Promise<Result> {
  const user = await requireUser();
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z
    .object({
      classId: z.string().uuid("Please select a class"),
      date: z.string().min(10, "Please select a date"),
    })
    .safeParse({ classId, date });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  const { getMemberIdByUserId } = await import("@/lib/os/members");
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { ok: false, error: "Member record not found. Please contact reception" };

  try {
    const res = await bookClass(user.gymId, parsed.data.classId, memberId, parsed.data.date);
    revalidatePath("/member/classes");
    return { ok: true, status: res.status };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof ClassError ? error.message : "Booking failed. Please try again",
    };
  }
}

export async function createPtPackAction(input: {
  memberId: string;
  sessionsTotal: number;
  expiry?: string;
  trainerId?: string | null;
}): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      memberId: z.string().uuid("Please select a member"),
      sessionsTotal: z.coerce.number().int().min(1).max(100),
      expiry: z.string().optional(),
      trainerId: z.string().uuid().nullable().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createPtPack(g.gymId, parsed.data);
    revalidatePath("/owner/classes");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof ClassError ? error.message : "PT pack could not be saved. Please try again",
    };
  }
}

export async function cancelBookingForSelfAction(bookingId: string): Promise<Result> {
  const user = await requireUser();
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z.string().uuid().safeParse(bookingId);
  if (!parsed.success) return { ok: false, error: "Invalid booking" };

  const { getMemberIdByUserId } = await import("@/lib/os/members");
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { ok: false, error: "Member record not found" };

  try {
    await cancelBooking(user.gymId, parsed.data, memberId);
    revalidatePath("/member/classes");
    revalidatePath("/owner/classes");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof ClassError ? error.message : "Booking could not be cancelled. Please try again",
    };
  }
}

export async function completePtSessionAction(ptPackId: string): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z.string().uuid().safeParse(ptPackId);
  if (!parsed.success) return { ok: false, error: "Invalid PT pack" };

  try {
    await completePtSession(g.gymId, parsed.data);
    revalidatePath("/owner/classes");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof ClassError ? error.message : "Session could not be completed. Please try again",
    };
  }
}
