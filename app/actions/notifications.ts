"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/os/notifications";

export async function markNotificationReadAction(id: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!isDbConfigured()) return { ok: false };
  await markNotificationRead(user.id, id);
  revalidatePath("/member/notifications");
  revalidatePath("/member");
  revalidatePath("/owner/notifications");
  revalidatePath("/owner");
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!isDbConfigured()) return { ok: false };
  await markAllNotificationsRead(user.id);
  revalidatePath("/member/notifications");
  revalidatePath("/member");
  revalidatePath("/owner/notifications");
  revalidatePath("/owner");
  return { ok: true };
}
