"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, requireStaff, requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import {
  assignLocker,
  closeCashBook,
  completeTask,
  createSupplier,
  createTask,
  getOrCreateThread,
  listThreadMessages,
  OpsError,
  recordPurchase,
  refundInvoice,
  releaseLocker,
  saveChecklist,
  sellProduct,
  sendChatMessage,
  staffCheckIn,
  staffCheckOut,
  staffIdForUser,
} from "@/lib/os/ops";

type Result = { ok: boolean; error?: string };

async function staffGuard(perm?: Parameters<typeof requirePermission>[0]) {
  const user = perm ? await requirePermission(perm) : await requireStaff();
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet" } as const;
  return { user, gymId: user.gymId } as const;
}

function fail(error: unknown, fallback: string): Result {
  return {
    ok: false,
    error: error instanceof OpsError ? error.message : fallback,
  };
}

/* Chat (C7) -------------------------------------------------------- */

export async function memberSendChatAction(
  body: string
): Promise<Result & { threadId?: string }> {
  const user = await requireUser();
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { ok: false, error: "Member record not found" };

  try {
    const threadId = await getOrCreateThread(user.gymId, memberId);
    await sendChatMessage(user.gymId, threadId, user.id, user.role, body);
    // Gym team ko in-app alert - otherwise owner ko tab tak pata not chalta when tak
    // that /owner/messages kholke poll na kare.
    try {
      const { notifyGymTeam } = await import("@/lib/os/notifications");
      await notifyGymTeam(user.gymId, {
        title: "New message from member",
        body: body.slice(0, 120),
        url: "/owner/messages",
      });
    } catch {
      /* notification best-effort */
    }
    revalidatePath("/member/chat");
    revalidatePath("/owner/messages");
    return { ok: true, threadId };
  } catch (error) {
    return fail(error, "Message could not be sent. Please try again");
  }
}

export async function memberThreadAction(): Promise<{
  threadId: string | null;
  messages: Awaited<ReturnType<typeof listThreadMessages>>;
}> {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) return { threadId: null, messages: [] };

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { threadId: null, messages: [] };

  const { threadForMember } = await import("@/lib/os/ops");
  const threadId = await threadForMember(user.gymId, memberId);
  if (!threadId) return { threadId: null, messages: [] };

  const messages = await listThreadMessages(user.gymId, threadId, user.id);
  return { threadId, messages };
}

export async function ownerThreadMessagesAction(threadId: string) {
  const g = await staffGuard("crm.manage");
  if ("error" in g) return [];
  const parsed = z.string().uuid().safeParse(threadId);
  if (!parsed.success) return [];
  try {
    return await listThreadMessages(g.gymId, parsed.data, g.user.id);
  } catch {
    return [];
  }
}

export async function ownerReplyChatAction(input: {
  threadId: string;
  body: string;
}): Promise<Result> {
  const g = await staffGuard("crm.manage");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({ threadId: z.string().uuid("Invalid thread"), body: z.string().min(1, "Enter a message") })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await sendChatMessage(g.gymId, parsed.data.threadId, g.user.id, g.user.role, parsed.data.body);
    const { notifyMemberOfReply } = await import("@/lib/os/notifications");
    await notifyMemberOfReply(g.gymId, parsed.data.threadId, parsed.data.body).catch(() => {});
    revalidatePath("/owner/messages");
    return { ok: true };
  } catch (error) {
    return fail(error, "Message could not be sent. Please try again");
  }
}

/* Tasks & checklist ------------------------------------------------- */

export async function createTaskAction(input: {
  title: string;
  assigneeId?: string;
  dueDate?: string;
}): Promise<Result> {
  const g = await staffGuard("staff.manage");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      title: z.string().min(2, "Enter task title"),
      assigneeId: z.string().uuid().optional().or(z.literal("")),
      dueDate: z.string().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createTask(g.gymId, {
      title: parsed.data.title,
      assigneeId: parsed.data.assigneeId || undefined,
      dueDate: parsed.data.dueDate || undefined,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch {
    return { ok: false, error: "Task could not be saved. Please try again" };
  }
}

export async function completeTaskAction(taskId: string): Promise<Result> {
  const g = await staffGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().uuid().safeParse(taskId);
  if (!parsed.success) return { ok: false, error: "Invalid task" };

  try {
    await completeTask(g.gymId, parsed.data);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch {
    return { ok: false, error: "Task could not be updated. Please try again" };
  }
}

export async function saveChecklistAction(
  done: Record<string, boolean>
): Promise<Result> {
  const g = await staffGuard();
  if ("error" in g) return { ok: false, error: g.error };

  try {
    await saveChecklist(g.gymId, g.user.id, done);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch {
    return { ok: false, error: "Checklist could not be saved. Please try again" };
  }
}

/* Staff attendance -------------------------------------------------- */

export async function staffSelfCheckInAction(): Promise<Result> {
  const g = await staffGuard();
  if ("error" in g) return { ok: false, error: g.error };

  const staffId = await staffIdForUser(g.gymId, g.user.id);
  if (!staffId) return { ok: false, error: "Staff record not found for your account" };

  try {
    await staffCheckIn(g.gymId, staffId);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (error) {
    return fail(error, "Check-in failed. Please try again");
  }
}

export async function staffSelfCheckOutAction(): Promise<Result> {
  const g = await staffGuard();
  if ("error" in g) return { ok: false, error: g.error };

  const staffId = await staffIdForUser(g.gymId, g.user.id);
  if (!staffId) return { ok: false, error: "Staff record not found for your account" };

  try {
    await staffCheckOut(g.gymId, staffId);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (error) {
    return fail(error, "Check-out failed. Please try again");
  }
}

/* Inventory ops ----------------------------------------------------- */

export async function assignLockerAction(input: {
  lockerId: string;
  memberId: string;
}): Promise<Result> {
  const g = await staffGuard("inventory.manage");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({ lockerId: z.string().uuid(), memberId: z.string().uuid("Please select a member") })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await assignLocker(g.gymId, parsed.data.lockerId, parsed.data.memberId);
    revalidatePath("/owner/inventory");
    return { ok: true };
  } catch {
    return { ok: false, error: "Locker could not be assigned. Please try again" };
  }
}

export async function releaseLockerAction(lockerId: string): Promise<Result> {
  const g = await staffGuard("inventory.manage");
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().uuid().safeParse(lockerId);
  if (!parsed.success) return { ok: false, error: "Invalid locker" };

  try {
    await releaseLocker(g.gymId, parsed.data);
    revalidatePath("/owner/inventory");
    return { ok: true };
  } catch {
    return { ok: false, error: "Locker could not be released. Please try again" };
  }
}

export async function sellProductAction(input: {
  productId: string;
  qty: number;
  mode: "cash" | "upi" | "card";
  memberId?: string;
}): Promise<Result & { total?: number }> {
  const g = await staffGuard("inventory.manage");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      productId: z.string().uuid(),
      qty: z.coerce.number().int().min(1).max(999),
      mode: z.enum(["cash", "upi", "card"]),
      memberId: z.string().uuid().optional().or(z.literal("")),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const res = await sellProduct(g.gymId, g.user.id, {
      productId: parsed.data.productId,
      qty: parsed.data.qty,
      mode: parsed.data.mode,
      memberId: parsed.data.memberId || undefined,
    });
    revalidatePath("/owner/inventory");
    revalidatePath("/owner/reports");
    return { ok: true, total: res.total };
  } catch (error) {
    return fail(error, "Sale failed. Please try again");
  }
}

export async function createSupplierAction(input: {
  name: string;
  phone?: string;
}): Promise<Result> {
  const g = await staffGuard("inventory.manage");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({ name: z.string().min(2, "Enter supplier name"), phone: z.string().optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createSupplier(g.gymId, parsed.data);
    revalidatePath("/owner/inventory");
    return { ok: true };
  } catch {
    return { ok: false, error: "Supplier could not be saved. Please try again" };
  }
}

export async function recordPurchaseAction(input: {
  supplierId?: string;
  productId: string;
  qty: number;
  cost: number;
  date?: string;
}): Promise<Result> {
  const g = await staffGuard("inventory.manage");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      supplierId: z.string().uuid().optional().or(z.literal("")),
      productId: z.string().uuid("Please select a product"),
      qty: z.coerce.number().int().min(1),
      cost: z.coerce.number().min(0),
      date: z.string().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await recordPurchase(g.gymId, {
      supplierId: parsed.data.supplierId || undefined,
      productId: parsed.data.productId,
      qty: parsed.data.qty,
      cost: parsed.data.cost,
      date: parsed.data.date || undefined,
    });
    revalidatePath("/owner/inventory");
    return { ok: true };
  } catch (error) {
    return fail(error, "Purchase could not be recorded. Please try again");
  }
}

/* Cash book + refund ------------------------------------------------ */

export async function closeCashBookAction(countedCash: number): Promise<Result> {
  const g = await staffGuard("billing.collect");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z.coerce.number().min(0).safeParse(countedCash);
  if (!parsed.success) return { ok: false, error: "Enter counted cash amount" };

  try {
    await closeCashBook(g.gymId, g.user.id, parsed.data);
    revalidatePath("/owner/billing");
    return { ok: true };
  } catch {
    return { ok: false, error: "Cash book could not be closed. Please try again" };
  }
}

export async function refundAction(input: {
  invoiceId: string;
  amount: number;
  reason?: string;
}): Promise<Result> {
  const user = await requireStaff();
  if (user.role !== "owner") return { ok: false, error: "Only the owner can issue refunds" };
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z
    .object({
      invoiceId: z.string().uuid("Invalid invoice"),
      amount: z.coerce.number().positive("Amount must be greater than 0"),
      reason: z.string().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await refundInvoice(user.gymId, user.id, parsed.data.invoiceId, parsed.data.amount, parsed.data.reason);
    revalidatePath("/owner/billing");
    return { ok: true };
  } catch (error) {
    return fail(error, "Refund failed. Please try again");
  }
}
