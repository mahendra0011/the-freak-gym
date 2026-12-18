"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  addMemberDocument,
  createBatch,
  createMember,
  freezeSubscription,
  MemberError,
  renewSubscription,
  setMemberNotes,
  setMemberStatus,
  unfreezeSubscription,
  updateMemberProfile,
  type UpdateMemberProfileInput,
} from "@/lib/os/members";
import { z } from "zod";
import { newMemberSchema, type NewMemberValues } from "@/lib/os/member-schema";

export async function createMemberAction(
  input: NewMemberValues
): Promise<{ ok: boolean; error?: string }> {
  const user = await requirePermission("members.create");

  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) {
    return { ok: false, error: "Database is not configured yet. Please try again later." };
  }

  const parsed = newMemberSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check the form and try again",
    };
  }

  let memberId: string;
  try {
    const result = await createMember(user.gymId, parsed.data);
    memberId = result.memberId;
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof MemberError
          ? error.message
          : "Member could not be created. Please try again",
    };
  }

  revalidatePath("/owner/members");
  redirect(`/owner/members/${memberId}`);
}

type MemberResult = { ok: boolean; error?: string; invoiceNo?: string };

async function memberGuard(
  permission: "members.create" | "members.edit" | "members.delete" | "members.view" = "members.create"
) {
  const user = await requirePermission(permission);
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) {
    return { error: "Database is not configured yet. Please try again later." } as const;
  }
  return { gymId: user.gymId } as const;
}

export async function updateMemberProfileAction(
  memberId: string,
  input: UpdateMemberProfileInput
): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  if (!input.name?.trim() || input.name.trim().length < 2) {
    return { ok: false, error: "Enter a valid member name" };
  }

  try {
    await updateMemberProfile(g.gymId, memberId, input);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MemberError ? error.message : "Could not update profile",
    };
  }

  revalidatePath(`/owner/members/${memberId}`);
  revalidatePath("/owner/members");
  return { ok: true };
}

export async function freezeAction(input: {
  subscriptionId: string;
  days: number;
  reason?: string;
}): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      subscriptionId: z.string().uuid("Invalid subscription"),
      days: z.coerce.number().int().min(1).max(365),
      reason: z.string().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await freezeSubscription(g.gymId, parsed.data.subscriptionId, parsed.data.days, parsed.data.reason);
    revalidatePath("/owner/members");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MemberError ? error.message : "Freeze failed. Please try again",
    };
  }
}

export async function unfreezeAction(subscriptionId: string): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z.string().uuid().safeParse(subscriptionId);
  if (!parsed.success) return { ok: false, error: "Invalid subscription" };

  try {
    await unfreezeSubscription(g.gymId, parsed.data);
    revalidatePath("/owner/members");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MemberError ? error.message : "Unfreeze failed. Please try again",
    };
  }
}

export async function renewAction(input: {
  memberId: string;
  planId: string;
  mode: "continue" | "today";
  startDate?: string;
  endDate?: string;
  discount?: number;
}): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      memberId: z.string().uuid("Invalid member"),
      planId: z.string().uuid("Please select a plan"),
      mode: z.enum(["continue", "today"]),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid start date").optional(),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid end date").optional(),
      discount: z.number().min(0).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const res = await renewSubscription(g.gymId, parsed.data.memberId, parsed.data.planId, parsed.data.mode, {
      staffInitiated: true,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      ...(parsed.data.discount !== undefined ? { discount: parsed.data.discount } : {}),
    } as Parameters<typeof renewSubscription>[4]);
    revalidatePath("/owner/members");
    revalidatePath("/owner/billing");
    return { ok: true, invoiceNo: res.invoiceNo };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MemberError ? error.message : "Renewal failed. Please try again",
    };
  }
}

export async function addDocumentAction(input: {
  memberId: string;
  type: string;
  url: string;
}): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      memberId: z.string().uuid("Invalid member"),
      type: z.string().min(1),
      url: z
        .string()
        .max(2_000_000)
        .refine(
          (v) =>
            /^https:\/\//i.test(v) ||
            /^data:image\/(png|jpeg|webp);base64,/i.test(v),
          "Enter a valid secure URL (Drive/Docs link) or upload an image"
        ),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await addMemberDocument(g.gymId, parsed.data.memberId, parsed.data);
    revalidatePath("/owner/members");
    return { ok: true };
  } catch {
    return { ok: false, error: "Document could not be added. Please try again" };
  }
}

export async function createBatchAction(input: {
  name: string;
  timing?: string;
  trainerId?: string | null;
}): Promise<MemberResult> {
  const g = await memberGuard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      name: z.string().min(2, "Enter batch name"),
      timing: z.string().optional(),
      trainerId: z.string().uuid().nullable().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await createBatch(g.gymId, parsed.data);
    revalidatePath("/owner/members");
    return { ok: true };
  } catch {
    return { ok: false, error: "Batch could not be created. Please try again" };
  }
}

export async function setMemberStatusAction(input: {
  memberId: string;
  status: "blocked" | "active";
}): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      memberId: z.string().uuid("Invalid member"),
      status: z.enum(["blocked", "active"]),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await setMemberStatus(g.gymId, parsed.data.memberId, parsed.data.status);
    revalidatePath("/owner/members");
    return { ok: true };
  } catch {
    return { ok: false, error: "Status could not be updated. Please try again" };
  }
}

export async function importMembersAction(input: {
  rows: { name: string; phone: string; email?: string; gender?: string; dob?: string }[];
}): Promise<{ ok: boolean; error?: string; imported?: number; skipped?: number }> {
  const g = await memberGuard();
  if ("error" in g) return { ok: false, error: g.error };

  const rows = (input.rows ?? []).slice(0, 500);
  let imported = 0;
  let skipped = 0;

  for (const row of rows) {
    const parsed = newMemberSchema.safeParse({
      name: row.name?.trim() ?? "",
      phone: row.phone ?? "",
      email: row.email?.trim() ?? "",
      gender: row.gender && ["male", "female", "other"].includes(row.gender) ? row.gender : "",
      dob: row.dob?.trim() ? row.dob.trim().slice(0, 10) : "",
      consent: true,
    });
    if (!parsed.success) {
      skipped++;
      continue;
    }
    try {
      await createMember(g.gymId, parsed.data);
      imported++;
    } catch {
      skipped++;
    }
  }

  revalidatePath("/owner/members");
  return { ok: true, imported, skipped };
}

export async function transferAction(input: {
  subscriptionId: string;
  toMemberId: string;
}): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      subscriptionId: z.string().uuid("Invalid subscription"),
      toMemberId: z.string().uuid("Please select a member"),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const { transferSubscription } = await import("@/lib/os/members");
    await transferSubscription(g.gymId, parsed.data.subscriptionId, parsed.data.toMemberId);
    revalidatePath("/owner/members");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MemberError ? error.message : "Transfer failed. Please try again",
    };
  }
}

export async function deleteSubscriptionAction(
  subscriptionId: string,
  memberId?: string
): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z.string().uuid("Invalid membership").safeParse(subscriptionId);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const { deleteSubscription } = await import("@/lib/os/members");
    const res = await deleteSubscription(g.gymId, parsed.data);
    if (!res.ok) return { ok: false, error: res.error };
    revalidatePath("/owner/members");
    if (memberId || res.memberId) {
      revalidatePath(`/owner/members/${memberId ?? res.memberId}`);
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not delete membership. Please try again." };
  }
}

export async function updateMemberPhotoAction(
  memberId: string,
  photoUrl: string
): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      memberId: z.string().uuid("Invalid member"),
      photoUrl: z.string().min(1, "Invalid photo"),
    })
    .safeParse({ memberId, photoUrl });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const { withTenant } = await import("@/lib/db/client");
    const { members, users } = await import("@/lib/db/schema");
    const { and, eq } = await import("drizzle-orm");
    await withTenant(g.gymId, async (tx) => {
      const [row] = await tx
        .select({ userId: members.userId })
        .from(members)
        .where(and(eq(members.id, parsed.data.memberId), eq(members.gymId, g.gymId)))
        .limit(1);
      if (!row?.userId) throw new Error("Member not found");
      // Photo lives on the login user row, not the member row.
      await tx
        .update(users)
        .set({ photoUrl: parsed.data.photoUrl, updatedAt: new Date() })
        .where(eq(users.id, row.userId));
    });
    revalidatePath(`/owner/members/${parsed.data.memberId}`);
    revalidatePath("/owner/members");
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not update photo. Please try again." };
  }
}

export async function deleteBatchAction(batchId: string): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z.string().uuid("Invalid batch").safeParse(batchId);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const { deleteBatch } = await import("@/lib/os/members");
    const res = await deleteBatch(g.gymId, parsed.data);
    if (!res.ok) return { ok: false, error: res.error };
    revalidatePath("/owner/batches");
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not delete batch. Please try again." };
  }
}

export async function upgradeAction(input: {
  memberId: string;
  newPlanId: string;
}): Promise<MemberResult> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({
      memberId: z.string().uuid("Invalid member"),
      newPlanId: z.string().uuid("Please select a plan"),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    const { upgradeSubscription } = await import("@/lib/os/members");
    const res = await upgradeSubscription(g.gymId, parsed.data.memberId, parsed.data.newPlanId);
    revalidatePath("/owner/members");
    revalidatePath("/owner/billing");
    return { ok: true, invoiceNo: res.invoiceNo };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MemberError ? error.message : "Upgrade failed. Please try again",
    };
  }
}

export async function searchMembersAction(query: string): Promise<
  { id: string; name: string; phone: string | null; memberCode: string }[]
> {
  const g = await memberGuard("members.view");
  if ("error" in g) return [];

  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const { listMembers } = await import("@/lib/os/members");
  const rows = await listMembers(g.gymId);
  return rows
    .filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.phone ?? "").includes(q) ||
        r.memberCode.toLowerCase().includes(q)
    )
    .slice(0, 6)
    .map((r) => ({ id: r.id, name: r.name, phone: r.phone, memberCode: r.memberCode }));
}

export async function saveMemberNotesAction(input: {
  memberId: string;
  notes: string;
}): Promise<{ ok: boolean; error?: string }> {
  const g = await memberGuard("members.edit");
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z
    .object({ memberId: z.string().uuid(), notes: z.string().max(4000) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid notes" };

  try {
    await setMemberNotes(g.gymId, parsed.data.memberId, parsed.data.notes);
    revalidatePath(`/owner/members/${parsed.data.memberId}`);
    return { ok: true };
  } catch {
    return { ok: false, error: "Notes could not be saved. Try again." };
  }
}

export async function deleteMemberAction(memberId: string): Promise<{ ok: boolean; error?: string }> {
  const g = await memberGuard("members.delete");
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().uuid().safeParse(memberId);
  if (!parsed.success) return { ok: false, error: "Invalid member" };
  try {
    const { deleteMember } = await import("@/lib/os/members");
    await deleteMember(g.gymId, parsed.data);
    revalidatePath("/owner/members");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MemberError ? error.message : "Member could not be deleted. Try again.",
    };
  }
}

export async function restoreMemberAction(memberId: string): Promise<{ ok: boolean; error?: string }> {
  const g = await memberGuard("members.delete");
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().uuid().safeParse(memberId);
  if (!parsed.success) return { ok: false, error: "Invalid member" };
  try {
    const { restoreMember } = await import("@/lib/os/members");
    await restoreMember(g.gymId, parsed.data);
    revalidatePath("/owner/members");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MemberError ? error.message : "Member could not be restored. Try again.",
    };
  }
}

export async function approveJoinAction(
  memberId: string,
  channels: ("email" | "sms" | "whatsapp")[] = ["email", "sms", "whatsapp"]
): Promise<{
  ok: boolean;
  error?: string;
  password?: string;
  memberCode?: string;
  emailSent?: boolean;
  channelsSent?: { email: boolean; sms: boolean; whatsapp: boolean };
}> {
  const g = await memberGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().uuid().safeParse(memberId);
  if (!parsed.success) return { ok: false, error: "Invalid member" };
  const allowed = Array.isArray(channels)
    ? channels.filter((c): c is "email" | "sms" | "whatsapp" => c === "email" || c === "sms" || c === "whatsapp")
    : [];
  if (allowed.length === 0) {
    return { ok: false, error: "Select at least one channel (Email, SMS or WhatsApp) to send the approval message." };
  }
  try {
    const { approveJoinRequest } = await import("@/lib/os/members");
    const result = await approveJoinRequest(g.gymId, parsed.data, allowed);
    try {
      const { notifyMemberUser } = await import("@/lib/os/notifications");
      await notifyMemberUser(g.gymId, parsed.data, {
        title: "Membership approved",
        body: "Your account is ready. Your login password was sent on the selected channel(s).",
      });
    } catch {
      /* notification best-effort */
    }
    revalidatePath("/owner/approvals");
    revalidatePath("/owner/members");
    revalidatePath("/owner/billing");
    revalidatePath(`/owner/members/${parsed.data}`);
    return { ok: true, ...result };
  } catch (error) {
    const { MemberError } = await import("@/lib/os/members");
    if (error instanceof MemberError) return { ok: false, error: error.message };
    return { ok: false, error: "Could not approve this join. Please try again." };
  }
}

export async function rejectJoinAction(
  memberId: string,
  reason?: string
): Promise<{ ok: boolean; error?: string }> {
  const g = await memberGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().uuid().safeParse(memberId);
  if (!parsed.success) return { ok: false, error: "Invalid member" };
  try {
    const { rejectJoinRequest } = await import("@/lib/os/members");
    await rejectJoinRequest(g.gymId, parsed.data, reason);
    try {
      const { notifyMemberUser } = await import("@/lib/os/notifications");
      await notifyMemberUser(g.gymId, parsed.data, {
        title: "Membership application rejected",
        body: reason?.trim() || "Contact the gym or check your application status page.",
      });
    } catch {
      /* notification best-effort */
    }
    revalidatePath("/owner/approvals");
    revalidatePath("/owner/members");
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not reject this join. Please try again." };
  }
}

export async function requestJoinCorrectionAction(
  memberId: string,
  note: string
): Promise<{ ok: boolean; error?: string }> {
  const g = await memberGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().uuid().safeParse(memberId);
  if (!parsed.success) return { ok: false, error: "Invalid member" };
  try {
    const { requestJoinCorrection } = await import("@/lib/os/members");
    await requestJoinCorrection(g.gymId, parsed.data, note);
    try {
      const { notifyMemberUser } = await import("@/lib/os/notifications");
      await notifyMemberUser(g.gymId, parsed.data, {
        title: "Application correction needed",
        body: note.trim() || "Please review your details and resubmit from the join page.",
      });
    } catch {
      /* notification best-effort */
    }
    revalidatePath("/owner/approvals");
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not request correction. Please try again." };
  }
}
