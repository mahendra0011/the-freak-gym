"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, requireStaff } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { auditLogs } from "@/lib/db/schema";
import { staffIdForUser } from "@/lib/os/ops";
import {
  addCertification,
  addCommissionEntry,
  addIncrement,
  addStaffDocument,
  addStaffNote,
  addStaffRating,
  addStaffWarning,
  createShift,
  decideLeave,
  ensureLeaveTypes,
  lockPayroll,
  markAttendance,
  recoverAdvance,
  recordAdvance,
  recordSalaryPayment,
  reassignTrainer,
  removeCertification,
  removeStaffDocument,
  requestLeave,
  runPayroll,
  saveEmploymentMeta,
  savePayrollSettings,
  saveRosterShift,
  saveTrainerProfile,
  StaffHrError,
  updateStaffPermissions,
} from "@/lib/os/staff-hr";
import type { Permission } from "@/lib/auth/permissions";

type Result = { ok: boolean; error?: string; devCode?: string; message?: string };

async function writeAudit(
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

function fail(error: unknown, fallback: string): Result {
  return {
    ok: false,
    error: error instanceof StaffHrError || error instanceof Error ? error.message : fallback,
  };
}

function noDb(): Result {
  return { ok: false, error: "Database is not configured yet. Please try again later." };
}

/** Owner-only guard for salary / bank / permissions / payroll actions. */
async function ownerGuard() {
  const user = await requireStaff();
  if (user.role !== "owner") return { error: "Only the owner can do this" } as const;
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet" } as const;
  return { user, gymId: user.gymId } as const;
}

async function manageGuard() {
  const user = await requirePermission("staff.manage");
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet" } as const;
  return { user, gymId: user.gymId } as const;
}

async function selfGuard() {
  const user = await requireStaff();
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet" } as const;
  const myStaffId = await staffIdForUser(user.gymId, user.id);
  return { user, gymId: user.gymId, myStaffId } as const;
}

/* ------------------------------------------------------------------ */
/* Employment, payroll settings, trainer profile                        */
/* ------------------------------------------------------------------ */

const employmentSchema = z.object({
  staffId: z.string().uuid(),
  employeeId: z.string().max(40).optional(),
  joiningDate: z.string().optional(),
  employmentType: z.enum(["full_time", "part_time", "contract", "freelance"]).optional(),
  probationEnd: z.string().optional(),
  weeklyOff: z.array(z.string()).max(7).optional(),
});

export async function saveStaffEmploymentAction(
  input: z.infer<typeof employmentSchema>
): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = employmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await saveEmploymentMeta(g.gymId, parsed.data.staffId, parsed.data);
    await writeAudit(g.gymId, g.user.id, "updated staff employment details", parsed.data.staffId);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save employment details");
  }
}

const payrollSchema = z.object({
  staffId: z.string().uuid(),
  salaryType: z.enum(["fixed", "per_session", "fixed_commission"]),
  monthlySalary: z.coerce.number().min(0).max(100_000_000),
  perSessionRate: z.coerce.number().min(0).max(1_000_000),
  commissionPercent: z.coerce.number().min(0).max(100),
  productCommissionPercent: z.coerce.number().min(0).max(100),
  overtimeRate: z.coerce.number().min(0).max(1_000_000),
  lateDeductionPerHour: z.coerce.number().min(0).max(1_000_000),
  paymentMode: z.enum(["bank", "upi", "cash"]),
  bankAccount: z.string().max(40).optional(),
  ifsc: z.string().max(20).optional(),
  upiId: z.string().max(80).optional(),
  canViewRevenue: z.boolean(),
});

export async function saveStaffPayrollAction(
  input: z.infer<typeof payrollSchema>
): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = payrollSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await savePayrollSettings(g.gymId, parsed.data.staffId, parsed.data);
    await writeAudit(g.gymId, g.user.id, "updated staff payroll settings", parsed.data.staffId, {
      salaryType: parsed.data.salaryType,
      monthlySalary: parsed.data.monthlySalary,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save payroll settings");
  }
}

const trainerSchema = z.object({
  staffId: z.string().uuid(),
  specializations: z.array(z.string()).max(20),
  experienceYears: z.coerce.number().int().min(0).max(60),
  capacity: z.coerce.number().int().min(1).max(500),
  bio: z.string().max(1000).optional(),
  showOnApp: z.boolean(),
});

export async function saveStaffTrainerAction(
  input: z.infer<typeof trainerSchema>
): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = trainerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await saveTrainerProfile(g.gymId, parsed.data.staffId, parsed.data);
    await writeAudit(g.gymId, g.user.id, "updated trainer profile", parsed.data.staffId);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save trainer profile");
  }
}

/* ------------------------------------------------------------------ */
/* Permissions                                                         */
/* ------------------------------------------------------------------ */

export async function updateStaffPermissionsAction(
  staffId: string,
  permissions: string[]
): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({ staffId: z.string().uuid(), permissions: z.array(z.string()).max(100) })
    .safeParse({ staffId, permissions });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    const myStaffId = await staffIdForUser(g.gymId, g.user.id);
    await updateStaffPermissions(
      g.gymId,
      parsed.data.staffId,
      parsed.data.permissions as Permission[],
      myStaffId
    );
    await writeAudit(g.gymId, g.user.id, "changed staff permissions", parsed.data.staffId, {
      permissions: parsed.data.permissions,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not update permissions");
  }
}

/* ------------------------------------------------------------------ */
/* Documents & certifications                                          */
/* ------------------------------------------------------------------ */

const docSchema = z.object({
  staffId: z.string().uuid(),
  docType: z.enum(["aadhaar", "pan", "dl", "certificate", "offer_letter", "other"]),
  number: z.string().max(40).optional(),
  fileName: z.string().max(160).optional(),
  // Sirf http(s) links - javascript:/data: URLs "View" par execute/Phish kar sakte hain.
  fileUrl: z
    .string()
    .max(1000)
    .refine((v) => v === "" || /^https?:\/\//i.test(v), "Document URL must start with http(s)://")
    .optional(),
  expiryDate: z.string().optional(),
});

export async function addStaffDocumentAction(
  input: z.infer<typeof docSchema>
): Promise<Result> {
  const g = await selfGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = docSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  if (g.user.role !== "owner") {
    // Staff may only add documents to their own record.
    if (!g.myStaffId || g.myStaffId !== parsed.data.staffId) {
      return { ok: false, error: "You can only manage your own documents" };
    }
  }
  try {
    await addStaffDocument(g.gymId, { ...parsed.data, uploadedBy: g.user.id });
    await writeAudit(g.gymId, g.user.id, "uploaded staff document", parsed.data.staffId, {
      docType: parsed.data.docType,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save document");
  }
}

export async function removeStaffDocumentAction(documentId: string): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().uuid().safeParse(documentId);
  if (!parsed.success) return { ok: false, error: "Invalid document" };
  try {
    await removeStaffDocument(g.gymId, parsed.data);
    await writeAudit(g.gymId, g.user.id, "deleted staff document", parsed.data);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not delete document");
  }
}

const certSchema = z.object({
  staffId: z.string().uuid(),
  name: z.string().min(2, "Enter the certification name").max(120),
  issuer: z.string().max(120).optional(),
  number: z.string().max(80).optional(),
  issueDate: z.string().optional(),
  expiryDate: z.string().optional(),
  fileUrl: z.string().max(1000).optional(),
});

export async function addCertificationAction(
  input: z.infer<typeof certSchema>
): Promise<Result> {
  const g = await selfGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = certSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  if (g.user.role !== "owner" && (!g.myStaffId || g.myStaffId !== parsed.data.staffId)) {
    return { ok: false, error: "You can only manage your own certifications" };
  }
  try {
    await addCertification(g.gymId, parsed.data);
    await writeAudit(g.gymId, g.user.id, "added certification", parsed.data.staffId, {
      name: parsed.data.name,
      expiryDate: parsed.data.expiryDate,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save certification");
  }
}

export async function removeCertificationAction(certificationId: string): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().uuid().safeParse(certificationId);
  if (!parsed.success) return { ok: false, error: "Invalid certification" };
  try {
    await removeCertification(g.gymId, parsed.data);
    await writeAudit(g.gymId, g.user.id, "deleted certification", parsed.data);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not delete certification");
  }
}

/* ------------------------------------------------------------------ */
/* Leaves                                                              */
/* ------------------------------------------------------------------ */

const leaveSchema = z.object({
  staffId: z.string().uuid(),
  typeId: z.string().uuid("Select a leave type"),
  fromDate: z.string().min(10),
  toDate: z.string().min(10),
  reason: z.string().max(500).optional(),
  replacementStaffId: z.string().uuid().optional(),
});

export async function requestLeaveAction(input: z.infer<typeof leaveSchema>): Promise<Result> {
  const g = await selfGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = leaveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  if (g.user.role !== "owner") {
    // Non-owners may only request leave for themselves.
    if (!g.myStaffId || g.myStaffId !== parsed.data.staffId) {
      return { ok: false, error: "You can only request leave for yourself" };
    }
  }
  try {
    await requestLeave(g.gymId, parsed.data);
    await writeAudit(g.gymId, g.user.id, "requested leave", parsed.data.staffId, {
      fromDate: parsed.data.fromDate,
      toDate: parsed.data.toDate,
    });
    if (g.user.role !== "owner") {
      try {
        const { notifyGymTeam } = await import("@/lib/os/notifications");
        await notifyGymTeam(g.gymId, {
          title: "New leave request",
          body: `${parsed.data.fromDate} → ${parsed.data.toDate} · approval pending`,
        });
      } catch {
        /* notification best-effort */
      }
    }
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not submit leave request");
  }
}

export async function decideLeaveAction(input: {
  leaveId: string;
  decision: "approved" | "rejected";
  replacementStaffId?: string;
}): Promise<Result> {
  const g = await manageGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({
      leaveId: z.string().uuid(),
      decision: z.enum(["approved", "rejected"]),
      replacementStaffId: z.string().uuid().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    const decided = await decideLeave(g.gymId, {
      leaveId: parsed.data.leaveId,
      decision: parsed.data.decision,
      approverUserId: g.user.id,
      replacementStaffId: parsed.data.replacementStaffId,
    });
    await writeAudit(
      g.gymId,
      g.user.id,
      `${parsed.data.decision === "approved" ? "approved" : "rejected"} leave request`,
      parsed.data.leaveId
    );
    try {
      const { notifyStaffUser } = await import("@/lib/os/notifications");
      await notifyStaffUser(g.gymId, decided.staffId, {
        title: `Leave request ${parsed.data.decision}`,
        body: parsed.data.decision === "approved" ? "Aapki leave approve ho gayi hai." : "Aapki leave request reject ho gayi hai.",
      });
    } catch {
      /* notification best-effort */
    }
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not update leave request");
  }
}

export async function ensureLeaveTypesAction(): Promise<{ ok: boolean; error?: string }> {
  const g = await manageGuard();
  if ("error" in g) return { ok: false, error: g.error };
  try {
    await ensureLeaveTypes(g.gymId);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not create leave types");
  }
}

/* ------------------------------------------------------------------ */
/* Roster & attendance                                                 */
/* ------------------------------------------------------------------ */

export async function saveRosterAction(input: {
  staffId: string;
  workDate: string;
  shiftId: string | null;
  note?: string;
}): Promise<Result> {
  const g = await manageGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({
      staffId: z.string().uuid(),
      workDate: z.string().min(10),
      shiftId: z.string().uuid().nullable(),
      note: z.string().max(300).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await saveRosterShift(g.gymId, { ...parsed.data, actorUserId: g.user.id });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save roster");
  }
}

export async function createShiftAction(input: {
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes?: number;
}): Promise<Result> {
  const g = await manageGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({
      name: z.string().min(1).max(60),
      startTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM"),
      endTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM"),
      graceMinutes: z.coerce.number().int().min(0).max(120).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await createShift(g.gymId, parsed.data);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not create shift");
  }
}

export async function markAttendanceAction(input: {
  staffId: string;
  workDate: string;
  status: "present" | "late" | "absent" | "leave" | "half_day" | "week_off" | "holiday";
  inAt?: string;
  outAt?: string;
  notes?: string;
  editReason?: string;
}): Promise<Result> {
  const g = await manageGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({
      staffId: z.string().uuid(),
      workDate: z.string().min(10),
      status: z.enum(["present", "late", "absent", "leave", "half_day", "week_off", "holiday"]),
      inAt: z.string().optional(),
      outAt: z.string().optional(),
      notes: z.string().max(500).optional(),
      editReason: z.string().max(500).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await markAttendance(g.gymId, { ...parsed.data, editedBy: g.user.id });
    await writeAudit(g.gymId, g.user.id, "edited staff attendance", parsed.data.staffId, {
      workDate: parsed.data.workDate,
      status: parsed.data.status,
      reason: parsed.data.editReason,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save attendance");
  }
}

/* ------------------------------------------------------------------ */
/* Payroll, payouts, advances, increments                              */
/* ------------------------------------------------------------------ */

export async function runPayrollAction(month: string): Promise<Result & { net?: number; staffCount?: number }> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().regex(/^\d{4}-\d{2}$/).safeParse(month);
  if (!parsed.success) return { ok: false, error: "Invalid month" };
  try {
    const res = await runPayroll(g.gymId, parsed.data, g.user.id);
    await writeAudit(g.gymId, g.user.id, `ran payroll for ${parsed.data}`, undefined, {
      staffCount: res.staffCount,
      net: res.net,
    });
    revalidatePath("/owner/staff");
    return { ok: true, net: res.net, staffCount: res.staffCount };
  } catch (e) {
    return fail(e, "Could not run payroll");
  }
}

export async function lockPayrollAction(month: string): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().regex(/^\d{4}-\d{2}$/).safeParse(month);
  if (!parsed.success) return { ok: false, error: "Invalid month" };
  try {
    await lockPayroll(g.gymId, parsed.data);
    await writeAudit(g.gymId, g.user.id, `locked payroll for ${parsed.data}`);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not lock payroll");
  }
}

const paySchema = z.object({
  payslipId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  mode: z.enum(["cash", "upi", "bank", "cheque"]),
  reference: z.string().max(120).optional(),
  proofUrl: z.string().max(1000).optional(),
  paidOn: z.string().min(10),
});

export async function recordSalaryPaymentAction(
  input: z.infer<typeof paySchema>
): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = paySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    const paid = await recordSalaryPayment(g.gymId, { ...parsed.data, paidBy: g.user.id });
    await writeAudit(g.gymId, g.user.id, "recorded salary payment", parsed.data.payslipId, {
      amount: parsed.data.amount,
      mode: parsed.data.mode,
    });
    try {
      const { notifyStaffUser } = await import("@/lib/os/notifications");
      await notifyStaffUser(g.gymId, paid.staffId, {
        title: "Salary payment received",
        body: `₹${paid.amount} aapke account mein record hua (${parsed.data.mode}).`,
      });
    } catch {
      /* notification best-effort */
    }
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not record payment");
  }
}

const advanceSchema = z.object({
  staffId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  givenOn: z.string().min(10),
  monthlyRecovery: z.coerce.number().min(0).optional(),
  notes: z.string().max(500).optional(),
});

export async function recordAdvanceAction(
  input: z.infer<typeof advanceSchema>
): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = advanceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await recordAdvance(g.gymId, { ...parsed.data, createdBy: g.user.id });
    await writeAudit(g.gymId, g.user.id, "recorded staff advance", parsed.data.staffId, {
      amount: parsed.data.amount,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not record advance");
  }
}

export async function recoverAdvanceAction(advanceId: string, amount: number): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({ advanceId: z.string().uuid(), amount: z.coerce.number().positive() })
    .safeParse({ advanceId, amount });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await recoverAdvance(g.gymId, parsed.data.advanceId, parsed.data.amount);
    await writeAudit(g.gymId, g.user.id, "recovered staff advance", parsed.data.advanceId, {
      amount: parsed.data.amount,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not recover advance");
  }
}

const incrementSchema = z.object({
  staffId: z.string().uuid(),
  newSalary: z.coerce.number().positive(),
  effectiveDate: z.string().min(10),
  reason: z.string().max(500).optional(),
});

export async function addIncrementAction(
  input: z.infer<typeof incrementSchema>
): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = incrementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await addIncrement(g.gymId, { ...parsed.data, createdBy: g.user.id });
    await writeAudit(g.gymId, g.user.id, "added salary increment", parsed.data.staffId, {
      newSalary: parsed.data.newSalary,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not add increment");
  }
}

/* ------------------------------------------------------------------ */
/* HR notes, warnings, ratings, commission                            */
/* ------------------------------------------------------------------ */

export async function addWarningAction(input: {
  staffId: string;
  note: string;
  severity?: "info" | "warning" | "serious";
}): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({
      staffId: z.string().uuid(),
      note: z.string().min(3).max(1000),
      severity: z.enum(["info", "warning", "serious"]).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await addStaffWarning(g.gymId, { ...parsed.data, createdBy: g.user.id });
    await writeAudit(g.gymId, g.user.id, "added staff warning", parsed.data.staffId);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save warning");
  }
}

export async function addNoteAction(input: { staffId: string; note: string }): Promise<Result> {
  const g = await manageGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({ staffId: z.string().uuid(), note: z.string().min(2).max(1000) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await addStaffNote(g.gymId, { ...parsed.data, createdBy: g.user.id });
    await writeAudit(g.gymId, g.user.id, "added staff note", parsed.data.staffId);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save note");
  }
}

export async function addRatingAction(input: {
  staffId: string;
  rating: number;
  comment?: string;
}): Promise<Result> {
  const g = await manageGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({
      staffId: z.string().uuid(),
      rating: z.coerce.number().int().min(1).max(5),
      comment: z.string().max(500).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await addStaffRating(g.gymId, parsed.data);
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save rating");
  }
}

export async function addCommissionAction(input: {
  staffId: string;
  amount: number;
  month: string;
  notes?: string;
}): Promise<Result> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({
      staffId: z.string().uuid(),
      amount: z.coerce.number(),
      month: z.string().regex(/^\d{4}-\d{2}$/),
      notes: z.string().max(500).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    await addCommissionEntry(g.gymId, { ...parsed.data, source: "manual" });
    await writeAudit(g.gymId, g.user.id, "added commission entry", parsed.data.staffId, {
      amount: parsed.data.amount,
      month: parsed.data.month,
    });
    revalidatePath("/owner/staff");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not save commission");
  }
}

export async function reassignTrainerAction(input: {
  fromStaffId: string;
  toStaffId: string;
}): Promise<Result & { reassigned?: number }> {
  const g = await ownerGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z
    .object({ fromStaffId: z.string().uuid(), toStaffId: z.string().uuid() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  try {
    const reassigned = await reassignTrainer(g.gymId, parsed.data.fromStaffId, parsed.data.toStaffId);
    await writeAudit(g.gymId, g.user.id, "reassigned trainer members", parsed.data.fromStaffId, {
      toStaffId: parsed.data.toStaffId,
      ptPacks: reassigned,
    });
    revalidatePath("/owner/staff");
    return { ok: true, reassigned };
  } catch (e) {
    return fail(e, "Could not reassign members");
  }
}

/* ------------------------------------------------------------------ */
/* Login invite                                                        */
/* ------------------------------------------------------------------ */
export async function sendStaffInviteAction(staffId: string): Promise<Result> {
  const g = await manageGuard();
  if ("error" in g) return { ok: false, error: g.error };
  const parsed = z.string().uuid().safeParse(staffId);
  if (!parsed.success) return { ok: false, error: "Invalid staff member" };

  try {
    const { withTenant } = await import("@/lib/db/client");
    const { staff, users } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    const row = await withTenant(g.gymId, async (tx) => {
      const [r] = await tx
        .select({ phone: users.phone, name: users.name, isActive: users.isActive })
        .from(staff)
        .innerJoin(users, eq(users.id, staff.userId))
        .where(eq(staff.id, parsed.data))
        .limit(1);
      return r;
    });
    if (!row?.phone) return { ok: false, error: "This staff member has no phone number" };
    if (!row.isActive) return { ok: false, error: "Reactivate this staff member first" };

    const { issueOtp } = await import("@/lib/auth/otp");
    const otp = await issueOtp(row.phone);
    if (!otp.ok) return { ok: false, error: otp.error };

    const { sendOtpSms, smsConfigured } = await import("@/lib/auth/sms");
    if (smsConfigured()) {
      const sent = await sendOtpSms(row.phone, otp.code);
      if (!sent.sent) return { ok: false, error: "Could not send the OTP SMS" };
    } else {
      console.log(`[FREAK STAFF INVITE] +91 ${row.phone} → ${otp.code}`);
    }
    await writeAudit(g.gymId, g.user.id, `sent login invite to ${row.name}`, parsed.data);
    return {
      ok: true,
      message: smsConfigured()
        ? "Login OTP sent by SMS"
        : "SMS is not configured. OTP logged on the server (dev only).",
      devCode: process.env.NODE_ENV === "production" || smsConfigured() ? undefined : otp.code,
    };
  } catch (e) {
    return fail(e, "Could not send invite");
  }
}
