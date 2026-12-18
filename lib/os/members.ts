import { randomInt } from "node:crypto";
import { cache } from "react";
import { and, asc, count, desc, eq, isNull, sql } from "drizzle-orm";
import { withTenant, type Db } from "@/lib/db/client";
import {
  attendance,
  batches,
  coupons,
  dues,
  freezes,
  invoices,
  memberDocuments,
  members,
  membershipPlans,
  payments,
  staff,
  subscriptions,
  users,
} from "@/lib/db/schema";
import {
  addDays,
  renewalStartDate,
  todayIST,
  type RenewalMode,
} from "./membership";
import { financialYearLabel, type NewMemberValues } from "./member-schema";

export class MemberError extends Error {}

export type MemberListRow = {
  id: string;
  memberCode: string;
  name: string;
  phone: string | null;
  photoUrl: string | null;
  gender?: string | null;
  dob?: string | null;
  status: string;
  joinedOn: string;
  planEnd: string | null;
  planStart?: string | null;
  planName?: string | null;
  batchName: string | null;
  hasDues: boolean;
  dueAmount?: number;
  ptEnd?: string | null;
  hasPt?: boolean;
  hasActivePt?: boolean;
  hasBiometric?: boolean;
  isDeleted?: boolean;
  updatedAt?: string | null;
};

// React cache(): dedupes identical reads within one server render (e.g. the
// owner layout's attention engine and the dashboard page both load members).
export const listMembers = cache(async function listMembers(
  gymId: string,
  opts?: { includeDeleted?: boolean }
): Promise<MemberListRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: members.id,
        memberCode: members.memberCode,
        name: users.name,
        phone: users.phone,
        photoUrl: users.photoUrl,
        gender: users.gender,
        dob: sql<string | null>`to_char(${users.dob}, 'YYYY-MM-DD')`,
        status: members.status,
        joinedOn: members.joinedOn,
        planEnd: sql<
          string | null
        >`(select to_char(max(${subscriptions.end}), 'YYYY-MM-DD') from ${subscriptions} where ${subscriptions.memberId} = ${members.id})`,
        planStart: sql<
          string | null
        >`(select to_char(s.start, 'YYYY-MM-DD') from ${subscriptions} s where s.member_id = ${members.id} order by s.end desc limit 1)`,
        planName: sql<
          string | null
        >`(select mp.name from ${subscriptions} s join membership_plans mp on mp.id = s.plan_id where s.member_id = ${members.id} order by s.end desc limit 1)`,
        batchName: sql<
          string | null
        >`(select b.name from batches b where b.id = ${members.batchId})`,
        hasDues: sql<boolean>`exists (
          select 1 from invoices i
          where i.member_id = ${members.id} and i.status in ('issued','partially_paid')
        )`,
        dueAmount: sql<number>`coalesce((select sum(d.amount) from dues d join invoices i on i.id = d.invoice_id where i.member_id = ${members.id} and d.status = 'pending'), 0)::float8`,
        ptEnd: sql<
          string | null
        >`(select to_char(max(p.expiry), 'YYYY-MM-DD') from pt_packs p where p.member_id = ${members.id})`,
        hasPt: sql<boolean>`exists (select 1 from pt_packs p where p.member_id = ${members.id})`,
        hasActivePt: sql<boolean>`exists (
          select 1 from pt_packs p
          where p.member_id = ${members.id}
            and (p.expiry is null or p.expiry >= current_date)
            and p.sessions_used < p.sessions_total
        )`,
        hasBiometric: sql<boolean>`(${members.cardNumber} is not null or ${members.pinHash} is not null)`,
        isDeleted: sql<boolean>`${members.deletedAt} is not null`,
        updatedAt: sql<string | null>`to_char(${members.updatedAt}, 'YYYY-MM-DD"T"HH24:MI:SS')`,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(opts?.includeDeleted ? sql`true` : sql`${members.deletedAt} is null`)
      // Expiring first (M5): soonest plan end first, no-plan members last
      .orderBy(
        sql`(select max(${subscriptions.end}) from ${subscriptions} where ${subscriptions.memberId} = ${members.id} and ${subscriptions.status} = 'active') asc nulls last`,
        desc(members.createdAt)
      );

    return rows.map((r) => ({
      ...r,
      hasDues: Boolean(r.hasDues) || Number(r.dueAmount ?? 0) > 0,
      dueAmount: Number(r.dueAmount ?? 0),
      hasPt: Boolean(r.hasPt),
      hasActivePt: Boolean(r.hasActivePt),
      hasBiometric: Boolean(r.hasBiometric),
      isDeleted: Boolean(r.isDeleted),
    }));
  });
});

export async function listPlans(gymId: string) {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: membershipPlans.id,
        name: membershipPlans.name,
        price: membershipPlans.price,
        joiningFee: membershipPlans.joiningFee,
        gstPercent: membershipPlans.gstPercent,
        durationDays: membershipPlans.durationDays,
        bonusDays: membershipPlans.bonusDays,
      })
      .from(membershipPlans)
      .where(eq(membershipPlans.active, true))
      .orderBy(asc(membershipPlans.sortOrder));
  });
}

export async function getMember(gymId: string, memberId: string) {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({
        id: members.id,
        memberCode: members.memberCode,
        status: members.status,
        joinedOn: members.joinedOn,
        source: members.source,
        notes: members.notes,
        cardNumber: members.cardNumber,
        pinHash: members.pinHash,
        customFieldsJson: members.customFieldsJson,
        batchId: members.batchId,
        batchName: batches.name,
        medicalFlagsJson: members.medicalFlagsJson,
        emergencyContactJson: members.emergencyContactJson,
        name: users.name,
        phone: users.phone,
        email: users.email,
        gender: users.gender,
        dob: users.dob,
        photoUrl: users.photoUrl,
        userId: users.id,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .leftJoin(batches, eq(batches.id, members.batchId))
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1);

    if (!row) return null;

    const [subs, dueRows] = await Promise.all([
      tx
        .select({
          id: subscriptions.id,
          planId: subscriptions.planId,
          planName: membershipPlans.name,
          start: subscriptions.start,
          end: subscriptions.end,
          status: subscriptions.status,
          autoRenew: subscriptions.autoRenew,
        })
        .from(subscriptions)
        .leftJoin(membershipPlans, eq(membershipPlans.id, subscriptions.planId))
        .where(eq(subscriptions.memberId, memberId))
        .orderBy(desc(subscriptions.start)),
      tx
        .select({
          total: sql<string>`coalesce(sum(${dues.amount}), 0)`,
        })
        .from(dues)
        .innerJoin(invoices, eq(invoices.id, dues.invoiceId))
        .where(and(eq(invoices.memberId, memberId), eq(dues.status, "pending"))),
    ]);

    // Never expose the PIN hash to client components — only whether one is set.
    const { pinHash, ...rest } = row;
    return {
      ...rest,
      hasPin: Boolean(pinHash),
      dueAmount: Number(dueRows[0]?.total ?? 0),
      subscriptions: subs,
    };
  });
}

/** Assign/clear a member's RFID card number (must be unique within the gym). */
export async function setMemberCard(
  gymId: string,
  memberId: string,
  cardNumber: string | null
): Promise<void> {
  const card = cardNumber?.trim() ? cardNumber.trim().slice(0, 64) : null;
  await withTenant(gymId, async (tx) => {
    if (card) {
      const [existing] = await tx
        .select({ id: members.id })
        .from(members)
        .where(and(eq(members.gymId, gymId), eq(members.cardNumber, card)))
        .limit(1);
      if (existing && existing.id !== memberId) {
        throw new Error("This card number is already assigned to another member");
      }
    }
    await tx
      .update(members)
      .set({ cardNumber: card, updatedAt: new Date() })
      .where(eq(members.id, memberId));
  });
}

/** Set/clear a member's check-in PIN hash and reset lockout state. */
export async function setMemberPinHash(
  gymId: string,
  memberId: string,
  pinHash: string | null
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx
      .update(members)
      .set({
        pinHash,
        pinFailedAttempts: 0,
        pinLockedUntil: null,
        updatedAt: new Date(),
      })
      .where(eq(members.id, memberId));
  });
}

/**
 * Next sequential member code (FRK-0001, FRK-0002 ...) for a gym.
 * Serialized per gym with an advisory transaction lock and based on the highest
 * existing FRK-#### number, so gaps, APP- codes and concurrent approvals never
 * hand out a duplicate code.
 */
export async function nextMemberCode(tx: Db, gymId: string): Promise<string> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`member-code:${gymId}`}))`);
  const rows = (await tx.execute(sql`
    select coalesce(max((substring(${members.memberCode} from '^FRK-([0-9]+)$'))::int), 0) as n
    from ${members}
    where ${members.gymId} = ${gymId}
  `)) as unknown as { n: number | string }[];
  const max = Number(rows[0]?.n ?? 0);
  return `FRK-${String(max + 1).padStart(4, "0")}`;
}

export async function createMember(
  gymId: string,
  input: NewMemberValues
): Promise<{ memberId: string; memberCode: string }> {
  return withTenant(gymId, async (tx) => {
    const [dup] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.phone, input.phone))
      .limit(1);

    if (dup) throw new MemberError("This phone number is already registered");

    const memberCode = await nextMemberCode(tx, gymId);

    const [createdUser] = await tx
      .insert(users)
      .values({
        gymId,
        name: input.name.trim(),
        phone: input.phone,
        email: input.email?.trim().toLowerCase() || null,
        gender: input.gender || null,
        dob: input.dob || null,
        photoUrl: input.photoUrl?.trim() || null,
        role: "member",
      })
      .returning({ id: users.id });

    const [member] = await tx
      .insert(members)
      .values({
        userId: createdUser.id,
        gymId,
        memberCode,
        status: "active",
        joinedOn: input.startDate || todayIST(),
        batchId: input.batchId || null,
        source: input.source || "walk-in",
        customFieldsJson: input.customFields ?? {},
        notes: input.notes || null,
        emergencyContactJson: {
          name: input.emergencyName || null,
          phone: input.emergencyPhone || null,
          relation: input.emergencyRelation || null,
        },
        medicalFlagsJson: {
          conditions: input.conditions || null,
          injuries: input.injuries || null,
        },
      })
      .returning({ id: members.id });

    if (input.planId) {
      const [plan] = await tx
        .select()
        .from(membershipPlans)
        .where(eq(membershipPlans.id, input.planId))
        .limit(1);

      if (plan) {
        const start = input.startDate || todayIST();
        // Coupon (B4): percent / flat / free_days
        let discount = 0;
        let extraDays = 0;
        if (input.couponCode?.trim()) {
          const codeU = input.couponCode.trim().toUpperCase();
          const [coupon] = await tx
            .select()
            .from(coupons)
            .where(and(eq(coupons.code, codeU), eq(coupons.gymId, gymId)))
            .limit(1);
          const couponValid =
            coupon &&
            coupon.active &&
            (!coupon.validTo || coupon.validTo >= todayIST()) &&
            (coupon.usageLimit == null || coupon.usedCount < coupon.usageLimit) &&
            (!Array.isArray(coupon.planIds) ||
              coupon.planIds.length === 0 ||
              coupon.planIds.includes(plan.id));
          if (couponValid) {
            await tx
              .update(coupons)
              .set({ usedCount: sql`${coupons.usedCount} + 1` })
              .where(eq(coupons.id, coupon.id));
            const base = Number(plan.price) + Number(plan.joiningFee);
            if (coupon.type === "percent") discount = Math.min(base, Math.round(base * (Number(coupon.value) / 100) * 100) / 100);
            else if (coupon.type === "flat") discount = Math.min(base, Number(coupon.value));
            else if (coupon.type === "free_days") extraDays = Math.round(Number(coupon.value));
          }
        }

        const end = addDays(start, plan.durationDays + plan.bonusDays + extraDays);
        await tx.insert(subscriptions).values({
          memberId: member.id,
          planId: plan.id,
          start,
          end,
          status: "active",
        });

        // Admission invoice (B8): price + joining fee - discount, GST on discounted base.
        const price = Number(plan.price);
        const joining = Number(plan.joiningFee);
        const gstPct = Number(plan.gstPercent);
        const subtotal = price + joining;
        const gst = Math.round(Math.max(0, subtotal - discount) * (gstPct / 100) * 100) / 100;
        const total = Math.max(0, subtotal - discount + gst);

        const [invCount] = await tx.select({ n: count() }).from(invoices);
        const invoiceNo = `FRK/${financialYearLabel(todayIST())}/${String(
          Number(invCount?.n ?? 0) + 1
        ).padStart(4, "0")}`;

        const payNow = Math.min(total, Math.max(0, input.payNow ?? 0));
        const [invoice] = await tx
          .insert(invoices)
          .values({
            gymId,
            memberId: member.id,
            invoiceNo,
            itemsJson: [
              { desc: plan.name, amount: price },
              ...(joining > 0 ? [{ desc: "Admission fee", amount: joining }] : []),
            ],
            subtotal: subtotal.toFixed(2),
            discount: discount.toFixed(2),
            gst: gst.toFixed(2),
            total: total.toFixed(2),
            status: payNow >= total ? "paid" : payNow > 0 ? "partially_paid" : "issued",
          })
          .returning({ id: invoices.id });

        if (payNow > 0) {
          await tx.insert(payments).values({
            invoiceId: invoice.id,
            memberId: member.id,
            amount: payNow.toFixed(2),
            mode: (input.payMode || "cash") as
              | "cash"
              | "upi"
              | "card"
              | "netbanking"
              | "cheque"
              | "online",
            status: "paid",
          });
        }

        if (payNow < total) {
          // Installments (B5): split remaining into N dues rows.
          const n = Math.max(1, Math.min(12, input.installments ?? 1));
          const remainingAmt = total - payNow;
          const per = Math.round((remainingAmt / n) * 100) / 100;
          const duesRows = Array.from({ length: n }, (_, i) => ({
            invoiceId: invoice.id,
            dueDate: addDays(todayIST(), 7 * (i + 1)),
            amount: (i === n - 1 ? remainingAmt - per * (n - 1) : per).toFixed(2),
            status: "pending",
          }));
          await tx.insert(dues).values(duesRows);
        }
      }
    }

    return { memberId: member.id, memberCode };
  });
}

/* ------------------------------------------------------------------ */
/* Batches (M6)                                                        */
/* ------------------------------------------------------------------ */

export async function listBatches(gymId: string) {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: batches.id,
        name: batches.name,
        timing: batches.timing,
        trainerName: sql<string | null>`(select u.name from staff s join users u on u.id = s.user_id where s.id = ${batches.trainerId})`,
      })
      .from(batches)
      .orderBy(asc(batches.name));
  });
}

export async function createBatch(
  gymId: string,
  input: { name: string; timing?: string; trainerId?: string | null }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    let trainerId: string | null = input.trainerId || null;
    if (trainerId) {
      const [t] = await tx
        .select({ id: staff.id })
        .from(staff)
        .where(and(eq(staff.id, trainerId), eq(staff.gymId, gymId)))
        .limit(1);
      if (!t) throw new MemberError("Trainer not found");
      trainerId = t.id;
    }
    const [row] = await tx
      .insert(batches)
      .values({ gymId, name: input.name.trim(), timing: input.timing?.trim() || null, trainerId })
      .returning({ id: batches.id });
    return { id: row.id };
  });
}

/* ------------------------------------------------------------------ */
/* Freeze / unfreeze (M9)                                              */
/* ------------------------------------------------------------------ */

export async function freezeSubscription(
  gymId: string,
  subscriptionId: string,
  days: number,
  reason?: string
): Promise<void> {
  if (!(days >= 1 && days <= 365)) throw new MemberError("Freeze days must be between 1 and 365");

  await withTenant(gymId, async (tx) => {
    const [sub] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, subscriptionId))
      .limit(1);
    if (!sub) throw new MemberError("Subscription not found");
    if (sub.status !== "active") throw new MemberError("Only an active subscription can be frozen");
    // Cumulative freeze cap: total frozen days may not exceed the plan allowance.
    const [subPlan] = await tx
      .select({ freezeDaysAllowed: membershipPlans.freezeDaysAllowed })
      .from(membershipPlans)
      .where(eq(membershipPlans.id, sub.planId))
      .limit(1);
    const allowance = subPlan?.freezeDaysAllowed ?? 0;
    if (allowance > 0 && sub.frozenDays + days > allowance) {
      throw new MemberError("Freeze days exceed the plan allowance");
    }

    const from = todayIST();
    const to = addDays(from, days - 1);

    await tx.insert(freezes).values({
      subscriptionId,
      fromDate: from,
      toDate: to,
      reason: reason || null,
    });

    await tx
      .update(subscriptions)
      .set({
        end: addDays(sub.end, days),
        frozenDays: sub.frozenDays + days,
        status: "frozen",
      })
      .where(eq(subscriptions.id, subscriptionId));

    await tx
      .update(members)
      .set({ status: "frozen" })
      .where(eq(members.id, sub.memberId));
  });
}

export async function unfreezeSubscription(
  gymId: string,
  subscriptionId: string
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [sub] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, subscriptionId))
      .limit(1);
    if (!sub) throw new MemberError("Subscription not found");
    if (sub.status !== "frozen") throw new MemberError("Only a frozen subscription can be unfrozen");

    await tx
      .update(subscriptions)
      .set({ status: "active" })
      .where(eq(subscriptions.id, subscriptionId));

    await tx
      .update(members)
      .set({ status: "active" })
      .where(eq(members.id, sub.memberId));
  });
}

/* Block / unblock (M4 manual status) */
export async function setMemberStatus(
  gymId: string,
  memberId: string,
  status: "blocked" | "active"
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.update(members).set({ status }).where(eq(members.id, memberId));
  });
}

/* ------------------------------------------------------------------ */
/* Self-signup join requests (awaiting owner approval)                 */
/* ------------------------------------------------------------------ */

export type JoinRequestRow = {
  memberId: string;
  name: string;
  phone: string | null;
  email: string | null;
  memberCode: string;
  joinedOn: string;
  appNo: string;
  planName: string | null;
  totalAmount: string | null;
  paidAmount: string | null;
  utr: string | null;
  paymentApp: string | null;
  proofUrl: string | null;
  qrSource: string | null;
  goal: string | null;
  address: string | null;
  bloodGroup: string | null;
  timing: string | null;
  startDate: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  medicalNotes: string | null;
  dob: string | null;
  gender: string | null;
};

function generate6CharPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[randomInt(chars.length)];
  }
  return out;
}

/** Members who joined via gym code or public QR and await owner approval. */
export async function listJoinRequests(gymId: string): Promise<JoinRequestRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        memberId: members.id,
        name: users.name,
        phone: users.phone,
        email: users.email,
        memberCode: members.memberCode,
        joinedOn: members.joinedOn,
        customFieldsJson: members.customFieldsJson,
        emergencyContactJson: members.emergencyContactJson,
        medicalFlagsJson: members.medicalFlagsJson,
        dob: users.dob,
        gender: users.gender,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        sql`${members.source} = 'self-signup' and ${members.status} = 'trial' and ${members.deletedAt} is null`
      )
      .orderBy(desc(members.joinedOn))
      .limit(50);
    return rows.map((r) => {
      const cf = (r.customFieldsJson as Record<string, string> | null) ?? {};
      return {
        memberId: r.memberId,
        name: r.name ?? "Member",
        phone: r.phone,
        email: r.email,
        memberCode: r.memberCode,
        joinedOn: r.joinedOn,
        appNo: cf.appNo || r.memberCode,
        planName: cf.joinPlanName || null,
        totalAmount: cf.totalAmount || null,
        paidAmount: cf.paidAmount || null,
        utr: cf.utr || null,
        paymentApp: cf.paymentApp || null,
        proofUrl: cf.proofUrl || null,
        qrSource: cf.qrSource || null,
        goal: cf.trainingType || null,
        address: cf.address || null,
        bloodGroup: cf.bloodGroup || null,
        timing: cf.timing || null,
        startDate: cf.startDate || null,
        emergencyName: (r.emergencyContactJson as Record<string, string> | null)?.name ?? null,
        emergencyPhone: (r.emergencyContactJson as Record<string, string> | null)?.phone ?? null,
        medicalNotes: (r.medicalFlagsJson as Record<string, string> | null)?.conditions ?? null,
        dob: r.dob ? String(r.dob).slice(0, 10) : null,
        gender: r.gender ?? null,
      };
    });
  });
}

export type RecentApprovalRow = {
  memberId: string;
  name: string;
  phone: string | null;
  memberCode: string;
  planName: string | null;
  paidAmount: string | null;
  approvedAt: string;
};

/** Recently approved / activated members with approval date & time. */
export async function listRecentApprovals(gymId: string, limit = 50): Promise<RecentApprovalRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        memberId: members.id,
        name: users.name,
        phone: users.phone,
        memberCode: members.memberCode,
        customFieldsJson: members.customFieldsJson,
        updatedAt: members.updatedAt,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        sql`${members.status} = 'active' and ${members.deletedAt} is null`
      )
      .orderBy(desc(members.updatedAt))
      .limit(limit);
    return rows.map((r) => {
      const cf = (r.customFieldsJson as Record<string, string> | null) ?? {};
      return {
        memberId: r.memberId,
        name: r.name ?? "Member",
        phone: r.phone,
        memberCode: r.memberCode,
        planName: cf.joinPlanName || null,
        paidAmount: cf.paidAmount || null,
        approvedAt: r.updatedAt.toISOString(),
      };
    });
  });
}

export type ApproveChannel = "email" | "sms" | "whatsapp";
export type ApproveChannelsSent = { email: boolean; sms: boolean; whatsapp: boolean };

/**
 * Approve a self-signup / QR join -> activates member, creates subscription/payment
 * if a plan was selected, and sends the approval message (with the login password)
 * on the channels the admin selected. The applicant's chosen password is reused;
 * legacy applications without one get a generated 6-character password.
 */
export async function approveJoinRequest(
  gymId: string,
  memberId: string,
  selectedChannels: ApproveChannel[] = ["email", "sms", "whatsapp"]
): Promise<{ password: string; memberCode: string; emailSent: boolean; channelsSent: ApproveChannelsSent }> {
  const channels = Array.from(new Set(selectedChannels)).filter(
    (c): c is ApproveChannel => c === "email" || c === "sms" || c === "whatsapp"
  );
  if (channels.length === 0) throw new MemberError("Select at least one channel to send the approval message");

  const { hashPassword } = await import("@/lib/auth/password");
  const { encryptField, decryptField } = await import("@/lib/os/field-crypto");

  const info = await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({
        id: members.id,
        userId: members.userId,
        memberCode: members.memberCode,
        joinedOn: members.joinedOn,
        status: members.status,
        customFieldsJson: members.customFieldsJson,
        name: users.name,
        email: users.email,
        phone: users.phone,
        passwordHash: users.passwordHash,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!row) throw new MemberError("Application not found");
    // Double-approval guard: a stale tab / second staff member must not approve again
    // (otherwise duplicate subscription + invoice + payment would be created).
    if (row.status !== "trial") {
      throw new MemberError("This application is already approved or rejected");
    }

    const cf = (row.customFieldsJson as Record<string, string> | null) ?? {};

    // Reuse the password the applicant set at join time (kept encrypted for admin
    // visibility + approval notification). Legacy applications get a generated one.
    const savedPassword = cf.appPasswordEnc ? decryptField(cf.appPasswordEnc) : null;
    let plainPassword: string;
    let nextHash = row.passwordHash;
    if (savedPassword && row.passwordHash) {
      plainPassword = savedPassword;
    } else {
      plainPassword = generate6CharPassword();
      nextHash = await hashPassword(plainPassword);
    }
    const passwordEnc = cf.appPasswordEnc && savedPassword ? cf.appPasswordEnc : encryptField(plainPassword);
    const updatePassword = nextHash !== row.passwordHash;

    let nextCode = row.memberCode;
    if (nextCode.startsWith("APP-")) {
      nextCode = await nextMemberCode(tx, gymId);
    }

    await tx
      .update(users)
      .set({ isActive: true, ...(updatePassword && nextHash ? { passwordHash: nextHash } : {}) })
      .where(eq(users.id, row.userId!));

    await tx
      .update(members)
      .set({
        status: "active",
        memberCode: nextCode,
        customFieldsJson: {
          ...cf,
          appPasswordEnc: passwordEnc,
          applicationStatus: "approved",
          approvedAt: new Date().toISOString(),
          approvalChannels: channels.join(","),
        },
        updatedAt: new Date(),
      })
      .where(eq(members.id, memberId));

    // Create subscription + invoice + payment if QR application selected a plan UUID
    const planId = cf.joinPlanId;
    if (planId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(planId)) {
      const [plan] = await tx
        .select()
        .from(membershipPlans)
        .where(and(eq(membershipPlans.id, planId), eq(membershipPlans.gymId, gymId)))
        .limit(1);
      if (plan) {
        const start = cf.startDate && /^\d{4}-\d{2}-\d{2}$/.test(cf.startDate) ? cf.startDate : todayIST();
        const end = addDays(start, plan.durationDays + plan.bonusDays);
        await tx.insert(subscriptions).values({
          memberId: row.id,
          planId: plan.id,
          start,
          end,
          status: "active",
        });

        const price = Number(plan.price);
        const joining = Number(plan.joiningFee);
        const gstPct = Number(plan.gstPercent);
        const subtotal = price + joining;
        const gst = Math.round(subtotal * (gstPct / 100) * 100) / 100;
        const total = Math.max(0, subtotal + gst);
        const paidNow = Math.min(total, Math.max(0, Number(cf.paidAmount ?? total)));

        const [invCount] = await tx.select({ n: count() }).from(invoices);
        const invoiceNo = `FRK/${financialYearLabel(todayIST())}/${String(Number(invCount?.n ?? 0) + 1).padStart(4, "0")}`;

        const [inv] = await tx
          .insert(invoices)
          .values({
            gymId,
            memberId: row.id,
            invoiceNo,
            itemsJson: [
              { desc: plan.name, amount: price },
              ...(joining > 0 ? [{ desc: "Admission fee", amount: joining }] : []),
            ],
            subtotal: subtotal.toFixed(2),
            discount: "0.00",
            gst: gst.toFixed(2),
            total: total.toFixed(2),
            status: paidNow >= total ? "paid" : paidNow > 0 ? "partially_paid" : "issued",
            notes: cf.utr ? `QR UPI UTR: ${cf.utr}` : null,
          })
          .returning({ id: invoices.id });

        if (paidNow > 0) {
          await tx.insert(payments).values({
            invoiceId: inv.id,
            memberId: row.id,
            amount: paidNow.toFixed(2),
            mode: "upi",
            status: "paid",
          });
        }
        if (paidNow < total) {
          await tx.insert(dues).values({
            invoiceId: inv.id,
            dueDate: addDays(todayIST(), 7),
            amount: (total - paidNow).toFixed(2),
            status: "pending",
          });
        }
      }
    }

    return {
      name: row.name,
      email: row.email,
      phone: row.phone,
      memberCode: nextCode,
      planName: cf.joinPlanName,
      appNo: cf.appNo,
      password: plainPassword,
    };
  });

  // Approval message (contains the login password) is sent only on the channels
  // the admin selected - never automatically emailed.
  const channelsSent: ApproveChannelsSent = { email: false, sms: false, whatsapp: false };

  if (channels.includes("email") && info.email) {
    try {
      const { sendJoinWelcomeEmail } = await import("@/lib/auth/email");
      const res = await sendJoinWelcomeEmail({
        email: info.email,
        name: info.name,
        phone: info.phone ?? "",
        password: info.password,
        planName: info.planName,
        appNo: info.appNo,
      });
      channelsSent.email = res.sent;
    } catch {
      channelsSent.email = false;
    }
  }

  if (channels.includes("sms") && info.phone) {
    try {
      const { sendApprovalSms } = await import("@/lib/auth/sms");
      const res = await sendApprovalSms(info.phone, {
        name: info.name,
        password: info.password,
        planName: info.planName,
      });
      channelsSent.sms = res.sent;
    } catch {
      channelsSent.sms = false;
    }
  }

  if (channels.includes("whatsapp") && info.phone) {
    try {
      const { sendApprovalWhatsApp } = await import("@/lib/auth/whatsapp");
      const res = await sendApprovalWhatsApp(info.phone, {
        name: info.name,
        password: info.password,
        planName: info.planName,
      });
      channelsSent.whatsapp = res.sent;
    } catch {
      channelsSent.whatsapp = false;
    }
  }

  return {
    password: info.password,
    memberCode: info.memberCode,
    emailSent: channelsSent.email,
    channelsSent,
  };
}

/** Reject a self-signup join -> blocked with optional reason. */
export async function rejectJoinRequest(gymId: string, memberId: string, reason?: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ status: members.status, customFieldsJson: members.customFieldsJson })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!row) throw new MemberError("Application not found");
    if (row.status !== "trial") throw new MemberError("This application is already decided");
    const cf = (row.customFieldsJson as Record<string, string> | null) ?? {};
    await tx
      .update(members)
      .set({
        status: "blocked",
        customFieldsJson: {
          ...cf,
          applicationStatus: "rejected",
          correctionNote: "",
          rejectionReason: reason?.trim() || "Rejected by admin",
        },
        updatedAt: new Date(),
      })
      .where(eq(members.id, memberId));
  });
}

/**
 * Ask the applicant to fix something (blurry screenshot, wrong amount, bad email)
 * without rejecting. Applicant resubmits from the same /join form.
 */
export async function requestJoinCorrection(gymId: string, memberId: string, note: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ status: members.status, customFieldsJson: members.customFieldsJson })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!row) throw new MemberError("Application not found");
    if (row.status !== "trial") throw new MemberError("This application is already decided");
    const cf = (row.customFieldsJson as Record<string, string> | null) ?? {};
    await tx
      .update(members)
      .set({
        customFieldsJson: {
          ...cf,
          applicationStatus: "need_correction",
          rejectionReason: "",
          correctionNote: note.trim() || "Please re-check your details and payment proof.",
        },
        updatedAt: new Date(),
      })
      .where(eq(members.id, memberId));
  });
}

/* ------------------------------------------------------------------ */
/* Renewal (B12)                                                       */
/* ------------------------------------------------------------------ */

export async function renewSubscription(
  gymId: string,
  memberId: string,
  planId: string,
  mode: RenewalMode = "continue",
  opts?: { staffInitiated?: boolean; startDate?: string; endDate?: string }
): Promise<{ invoiceNo: string; start: string; end: string }> {
  return withTenant(gymId, async (tx) => {
    const [plan] = await tx
      .select()
      .from(membershipPlans)
      .where(and(eq(membershipPlans.id, planId), eq(membershipPlans.gymId, gymId)))
      .limit(1);
    if (!plan) throw new MemberError("Plan not found");
    if (!plan.active) throw new MemberError("This plan is not available");

    const [memberRow] = await tx
      .select({ status: members.status, deletedAt: members.deletedAt })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1);
    if (!memberRow || memberRow.deletedAt) throw new MemberError("Member not found");
    // A blocked/cancelled/awaiting-approval member must not self-reactivate;
    // staff renewal (explicit re-underwrite) may pass staffInitiated.
    if (
      !opts?.staffInitiated &&
      (memberRow.status === "blocked" || memberRow.status === "cancelled" || memberRow.status === "trial")
    ) {
      throw new MemberError("Your membership is not active. Please contact the gym to renew.");
    }

    const subs = await tx
      .select({ end: subscriptions.end })
      .from(subscriptions)
      .where(eq(subscriptions.memberId, memberId))
      .orderBy(desc(subscriptions.end))
      .limit(1);

    const defaultStart = renewalStartDate(subs[0]?.end ?? null, todayIST(), mode);
    // Early renewal bonus (B12): renewing before expiry earns plan bonus days;
    // renewing after expiry starts today without bonus.
    const renewingEarly = subs[0] ? subs[0].end >= todayIST() : false;
    const planDays = plan.durationDays + (renewingEarly ? plan.bonusDays : 0);

    // Staff can override the period from the member Renew dialog. A custom
    // start recomputes the end from the plan; an explicit end always wins.
    let start = defaultStart;
    let end = addDays(defaultStart, planDays);
    const customStart = opts?.startDate?.trim() ?? "";
    const customEnd = opts?.endDate?.trim() ?? "";
    if (customStart || customEnd) {
      if (!opts?.staffInitiated) throw new MemberError("Custom membership dates are staff-only");
      if (customStart) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(customStart)) throw new MemberError("Enter a valid start date");
        start = customStart;
        end = addDays(start, planDays);
      }
      if (customEnd) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(customEnd)) throw new MemberError("Enter a valid end date");
        end = customEnd;
      }
      if (end < start) throw new MemberError("End date cannot be before the start date");
    }

    await tx.insert(subscriptions).values({
      memberId,
      planId: plan.id,
      start,
      end,
      status: "active",
    });

    const price = Number(plan.price);
    const joining = Number(plan.joiningFee);
    const gstPct = Number(plan.gstPercent);
    const subtotal = price + joining;
    const gst = Math.round(subtotal * (gstPct / 100) * 100) / 100;
    const total = subtotal + gst;

    const [invCount] = await tx.select({ n: count() }).from(invoices);
    const invoiceNo = `FRK/${financialYearLabel(todayIST())}/${String(
      Number(invCount?.n ?? 0) + 1
    ).padStart(4, "0")}`;

    const [invoice] = await tx
      .insert(invoices)
      .values({
        gymId,
        memberId,
        invoiceNo,
        itemsJson: [
          { desc: `${plan.name} (renewal)`, amount: price },
          ...(joining > 0 ? [{ desc: "Admission fee", amount: joining }] : []),
        ],
        subtotal: subtotal.toFixed(2),
        discount: "0",
        gst: gst.toFixed(2),
        total: total.toFixed(2),
        status: "issued",
      })
      .returning({ id: invoices.id });

    await tx.insert(dues).values({
      invoiceId: invoice.id,
      dueDate: start,
      amount: total.toFixed(2),
      status: "pending",
    });

    await tx.update(members).set({ status: "active" }).where(eq(members.id, memberId));

    return { invoiceNo, start, end };
  });
}

/* ------------------------------------------------------------------ */
/* Documents (M3)                                                      */
/* ------------------------------------------------------------------ */

export type MemberDocumentRow = {
  id: string;
  type: string;
  url: string;
  verified: boolean;
  createdAt: string;
};

/** Toggle a document's verified flag (owner reviewed the linked file). */
export async function setDocumentVerified(
  gymId: string,
  documentId: string,
  verified: boolean
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [doc] = await tx
      .select({ id: memberDocuments.id, memberId: memberDocuments.memberId })
      .from(memberDocuments)
      .innerJoin(members, eq(members.id, memberDocuments.memberId))
      .where(and(eq(memberDocuments.id, documentId), eq(members.gymId, gymId)))
      .limit(1);
    if (!doc) throw new MemberError("Document not found");
    await tx
      .update(memberDocuments)
      .set({ verified })
      .where(eq(memberDocuments.id, documentId));
  });
}

export async function listMemberDocuments(
  gymId: string,
  memberId: string
): Promise<MemberDocumentRow[]> {
  void gymId;
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(memberDocuments)
      .where(eq(memberDocuments.memberId, memberId))
      .orderBy(desc(memberDocuments.createdAt));

    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  });
}

export async function addMemberDocument(
  gymId: string,
  memberId: string,
  input: { type: string; url: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.insert(memberDocuments).values({
      memberId,
      type: input.type,
      url: input.url.trim(),
    });
  });
}

/* ------------------------------------------------------------------ */
/* Attendance history (A7)                                             */
/* ------------------------------------------------------------------ */

export async function getMemberAttendance(
  gymId: string,
  memberId: string,
  limit = 60
): Promise<{ date: string; checkIn: string }[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({ checkIn: attendance.checkIn })
      .from(attendance)
      .where(eq(attendance.memberId, memberId))
      .orderBy(desc(attendance.checkIn))
      .limit(limit);

    return rows.map((r) => ({
      checkIn: r.checkIn.toISOString(),
      // IST calendar date - a UTC slice shows the previous day before 05:30 IST.
      date: new Date(r.checkIn.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10),
    }));
  });
}

export async function getMemberIdByUserId(
  gymId: string,
  userId: string
): Promise<string | null> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ id: members.id })
      .from(members)
      .where(
        and(
          eq(members.userId, userId),
          eq(members.gymId, gymId),
          isNull(members.deletedAt)
        )
      )
      .limit(1);
    return row?.id ?? null;
  });
}

/* ------------------------------------------------------------------ */
/* Transfer & upgrade (M9)                                             */
/* ------------------------------------------------------------------ */

export async function transferSubscription(
  gymId: string,
  subscriptionId: string,
  toMemberId: string
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [sub] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, subscriptionId))
      .limit(1);
    if (!sub) throw new MemberError("Subscription not found");

    const [target] = await tx
      .select({ id: members.id })
      .from(members)
      .where(eq(members.id, toMemberId))
      .limit(1);
    if (!target) throw new MemberError("Target member not found");
    if (target.id === sub.memberId) throw new MemberError("Cannot transfer to the same member");

    const [newSub] = await tx
      .insert(subscriptions)
      .values({
        memberId: toMemberId,
        planId: sub.planId,
        start: sub.start,
        end: sub.end,
        status: sub.status,
        frozenDays: sub.frozenDays,
      })
      .returning({ id: subscriptions.id });

    void newSub;
    await tx
      .update(subscriptions)
      .set({ status: "cancelled" })
      .where(eq(subscriptions.id, subscriptionId));

    await tx
      .update(members)
      .set({ status: "cancelled" })
      .where(eq(members.id, sub.memberId));
    await tx
      .update(members)
      .set({ status: "active" })
      .where(eq(members.id, toMemberId));
  });
}

export async function upgradeSubscription(
  gymId: string,
  memberId: string,
  newPlanId: string
): Promise<{ invoiceNo: string; difference: number }> {
  const { upgradeDifference, daysBetween } = await import("./membership");
  return withTenant(gymId, async (tx) => {
    const [newPlan] = await tx
      .select()
      .from(membershipPlans)
      .where(
        and(
          eq(membershipPlans.id, newPlanId),
          eq(membershipPlans.gymId, gymId)
        )
      )
      .limit(1);
    if (!newPlan) throw new MemberError("Plan not found");
    if (!newPlan.active) throw new MemberError("This plan is not available");

    const [memberRow] = await tx
      .select({ status: members.status, deletedAt: members.deletedAt })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1);
    if (!memberRow || memberRow.deletedAt) throw new MemberError("Member not found");
    if (memberRow.status === "blocked" || memberRow.status === "cancelled") {
      throw new MemberError("This membership is not active");
    }

    const subs = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.memberId, memberId))
      .orderBy(desc(subscriptions.end))
      .limit(1);
    const current = subs[0];
    if (!current) throw new MemberError("No current subscription to upgrade");
    if (current.status !== "active" || current.end < todayIST()) {
      throw new MemberError("Only an active, unexpired subscription can be upgraded. Please renew instead.");
    }

    const [oldPlan] = await tx
      .select()
      .from(membershipPlans)
      .where(eq(membershipPlans.id, current.planId))
      .limit(1);

    const today = todayIST();
    const remaining = Math.max(0, daysBetween(today, current.end));
    const diff = oldPlan
      ? upgradeDifference({
          oldPrice: Number(oldPlan.price),
          oldPlanDays: oldPlan.durationDays,
          newPrice: Number(newPlan.price),
          newPlanDays: newPlan.durationDays,
          remainingDays: remaining,
        })
      : Number(newPlan.price);
    if (diff < 0) {
      throw new MemberError("This plan is cheaper than the remaining value — please renew instead of upgrading");
    }

    const [invCount] = await tx.select({ n: count() }).from(invoices);
    const invoiceNo = `FRK/${financialYearLabel(today)}/${String(Number(invCount?.n ?? 0) + 1).padStart(4, "0")}`;

    const [invoice] = await tx
      .insert(invoices)
      .values({
        gymId,
        memberId,
        invoiceNo,
        itemsJson: [{ desc: `${newPlan.name} (upgrade)`, amount: diff }],
        subtotal: diff.toFixed(2),
        discount: "0",
        gst: "0",
        total: diff.toFixed(2),
        status: diff > 0 ? "issued" : "paid",
      })
      .returning({ id: invoices.id });

    if (diff > 0) {
      await tx.insert(dues).values({
        invoiceId: invoice.id,
        dueDate: today,
        amount: diff.toFixed(2),
        status: "pending",
      });
    }

    await tx
      .update(subscriptions)
      .set({ status: "cancelled" })
      .where(eq(subscriptions.id, current.id));

    await tx.insert(subscriptions).values({
      memberId,
      planId: newPlan.id,
      start: today,
      end: addDays(today, newPlan.durationDays + newPlan.bonusDays),
      status: "active",
      parentSubId: current.id,
    });

    return { invoiceNo, difference: diff };
  });
}

/* ------------------------------------------------------------------ */
/* Birthdays + duplicate detection                                     */
/* ------------------------------------------------------------------ */
export type BirthdayRow = {
  memberId: string;
  name: string;
  memberCode: string;
  phone: string | null;
  dob: string;
  daysUntil: number;
  turns: number;
};

export async function listUpcomingBirthdays(gymId: string, days = 14): Promise<BirthdayRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        memberId: members.id,
        memberCode: members.memberCode,
        name: users.name,
        phone: users.phone,
        dob: users.dob,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(sql`${users.dob} is not null`);

    const today = todayIST();
    const [ty, tm, td] = today.split("-").map(Number);
    const todayUtc = Date.UTC(ty, tm - 1, td);

    const out: BirthdayRow[] = [];
    for (const r of rows) {
      if (!r.dob) continue;
      const [, bm, bd] = r.dob.split("-").map(Number);
      if (!bm || !bd) continue;
      // Birthday in the current year (handle Feb 29 gracefully).
      const year = ty;
      let next = Date.UTC(year, bm - 1, bd);
      if (Number.isNaN(next)) continue;
      if (next < todayUtc) next = Date.UTC(year + 1, bm - 1, bd);
      const diff = Math.round((next - todayUtc) / 86400000);
      if (diff > days) continue;
      const byear = Number(r.dob.slice(0, 4));
      const turns = Number.isNaN(byear) ? 0 : (next === Date.UTC(ty, bm - 1, bd) ? ty : ty + 1) - byear;
      out.push({
        memberId: r.memberId,
        name: r.name,
        memberCode: r.memberCode,
        phone: r.phone,
        dob: r.dob,
        daysUntil: diff,
        turns,
      });
    }
    return out.sort((a, b) => a.daysUntil - b.daysUntil);
  });
}

export type DuplicateGroup = {
  key: string;
  members: { id: string; memberCode: string; name: string; phone: string | null }[];
};

/** Same normalised name (and/or same last-6 phone) appearing twice. */
export async function listDuplicateSuspects(gymId: string): Promise<DuplicateGroup[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: members.id,
        memberCode: members.memberCode,
        name: users.name,
        phone: users.phone,
      })
      .from(members)
      .leftJoin(users, eq(users.id, members.userId));

    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const groups = new Map<string, DuplicateGroup["members"]>();

    for (const raw of rows) {
      const r = { ...raw, name: raw.name ?? "Unknown" };
      const nameKey = norm(r.name ?? "");
      if (nameKey.length >= 4) {
        const key = `name:${nameKey}`;
        groups.set(key, [...(groups.get(key) ?? []), r]);
      }
      const phoneTail = (r.phone ?? "").replace(/\D/g, "").slice(-6);
      if (phoneTail.length === 6) {
        const key = `phone:${phoneTail}`;
        groups.set(key, [...(groups.get(key) ?? []), r]);
      }
    }

    return Array.from(groups.entries())
      .filter(([, list]) => new Set(list.map((m) => m.id)).size > 1)
      .map(([key, list]) => {
        const seen = new Set<string>();
        return {
          key,
          members: list.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true))),
        };
      })
      .slice(0, 10);
  });
}

/** Save the owner's private notes + custom tags on a member. */
export async function setMemberNotes(
  gymId: string,
  memberId: string,
  notes: string
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx
      .update(members)
      .set({ notes: notes.trim().slice(0, 4000), updatedAt: new Date() })
      .where(eq(members.id, memberId));
  });
}

/* ------------------------------------------------------------------ */
/* Trash (soft delete / restore)                                       */
/* ------------------------------------------------------------------ */

export type DeletedMemberRow = {
  id: string;
  memberCode: string;
  name: string;
  phone: string | null;
  status: string;
  deletedAt: string;
};

export async function deleteMember(gymId: string, memberId: string): Promise<void> {
  let deletedUserId: string | null = null;
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({
        id: members.id,
        deletedAt: members.deletedAt,
        userId: members.userId,
      })
      .from(members)
      .where(eq(members.id, memberId))
      .limit(1);
    if (!row) throw new MemberError("Member not found");
    if (row.deletedAt) throw new MemberError("Member is already in the trash");
    await tx
      .update(members)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(members.id, memberId));
    // Trashing a member must also cut off login: deactivate the linked user
    // (restoreMember reactivates) and revoke all of their sessions below.
    if (row.userId) {
      deletedUserId = row.userId;
      await tx
        .update(users)
        .set({ isActive: false })
        .where(eq(users.id, row.userId));
    }
  });
  if (deletedUserId) {
    const { revokeAllSessions } = await import("@/lib/auth/session");
    await revokeAllSessions(deletedUserId).catch(() => {});
  }
}

export async function restoreMember(gymId: string, memberId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({
        id: members.id,
        deletedAt: members.deletedAt,
        status: members.status,
        userId: members.userId,
      })
      .from(members)
      .where(eq(members.id, memberId))
      .limit(1);
    if (!row) throw new MemberError("Member not found");
    if (!row.deletedAt) throw new MemberError("Member is not in trash");
    await tx
      .update(members)
      .set({
        deletedAt: null,
        status: row.status === "blocked" ? "blocked" : "inactive",
        updatedAt: new Date(),
      })
      .where(eq(members.id, memberId));
    if (row.userId) {
      await tx
        .update(users)
        .set({ isActive: true })
        .where(eq(users.id, row.userId));
    }
  });
}

export async function listDeletedMembers(gymId: string): Promise<DeletedMemberRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: members.id,
        memberCode: members.memberCode,
        name: users.name,
        phone: users.phone,
        photoUrl: users.photoUrl,
        status: members.status,
        deletedAt: members.deletedAt,
      })
      .from(members)
      .leftJoin(users, eq(users.id, members.userId))
      .where(sql`${members.deletedAt} is not null`)
      .orderBy(desc(members.deletedAt))
      .limit(100);
    return rows
      .filter((r) => r.deletedAt != null)
      .map((r) => ({
        id: r.id,
        memberCode: r.memberCode,
        name: r.name ?? "Unknown",
        phone: r.phone,
        status: r.status,
        deletedAt: (r.deletedAt as Date).toISOString(),
      }));
  });
}

export type UpdateMemberProfileInput = {
  name: string;
  phone: string;
  email?: string;
  gender?: "male" | "female" | "other" | "";
  dob?: string;
  source?: string;
  trainingType?: string;
  occupation?: string;
  address?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  emergencyRelation?: string;
  conditions?: string;
  injuries?: string;
};

export async function updateMemberProfile(
  gymId: string,
  memberId: string,
  input: UpdateMemberProfileInput
) {
  return withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({
        id: members.id,
        userId: members.userId,
        customFieldsJson: members.customFieldsJson,
        medicalFlagsJson: members.medicalFlagsJson,
        emergencyContactJson: members.emergencyContactJson,
      })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1);

    if (!existing) throw new MemberError("Member not found");

    const prevCustom = (existing.customFieldsJson as Record<string, string> | null) ?? {};
    const nextCustom: Record<string, string> = { ...prevCustom };
    if (input.trainingType !== undefined) {
      if (input.trainingType.trim()) nextCustom.trainingType = input.trainingType.trim();
      else delete nextCustom.trainingType;
    }
    if (input.occupation !== undefined) {
      if (input.occupation.trim()) nextCustom.occupation = input.occupation.trim();
      else delete nextCustom.occupation;
    }
    if (input.address !== undefined) {
      if (input.address.trim()) nextCustom.address = input.address.trim();
      else delete nextCustom.address;
    }

    const prevEmergency = (existing.emergencyContactJson as Record<string, string> | null) ?? {};
    const nextEmergency = {
      ...prevEmergency,
      ...(input.emergencyName !== undefined ? { name: input.emergencyName.trim() } : {}),
      ...(input.emergencyPhone !== undefined ? { phone: input.emergencyPhone.trim() } : {}),
      ...(input.emergencyRelation !== undefined ? { relation: input.emergencyRelation.trim() } : {}),
    };

    const prevMedical = (existing.medicalFlagsJson as Record<string, string> | null) ?? {};
    const nextMedical = {
      ...prevMedical,
      ...(input.conditions !== undefined ? { conditions: input.conditions.trim() } : {}),
      ...(input.injuries !== undefined ? { injuries: input.injuries.trim() } : {}),
    };

    await tx
      .update(members)
      .set({
        source: input.source?.trim() || null,
        customFieldsJson: nextCustom,
        emergencyContactJson: nextEmergency,
        medicalFlagsJson: nextMedical,
        updatedAt: new Date(),
      })
      .where(eq(members.id, memberId));

    if (existing.userId) {
      await tx
        .update(users)
        .set({
          name: input.name.trim(),
          phone: input.phone.trim() || null,
          email: input.email?.trim() || null,
          gender: input.gender ? input.gender : null,
          dob: input.dob?.trim() || null,
        })
        .where(eq(users.id, existing.userId));
    }

    return { ok: true as const };
  });
}

export async function deleteSubscription(gymId: string, subscriptionId: string) {
  return withTenant(gymId, async (tx) => {
    const [deleted] = await tx
      .delete(subscriptions)
      .where(eq(subscriptions.id, subscriptionId))
      .returning({ id: subscriptions.id, memberId: subscriptions.memberId });
    if (!deleted) return { ok: false as const, error: "Membership not found" };
    return { ok: true as const, memberId: deleted.memberId };
  });
}

export async function deleteBatch(gymId: string, batchId: string) {
  return withTenant(gymId, async (tx) => {
    const [deleted] = await tx
      .delete(batches)
      .where(and(eq(batches.id, batchId), eq(batches.gymId, gymId)))
      .returning({ id: batches.id });
    if (!deleted) return { ok: false as const, error: "Batch not found" };
    return { ok: true as const };
  });
}
