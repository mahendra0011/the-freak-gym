import { and, desc, eq, isNull, lte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  leadActivities,
  leads,
  members,
  membershipPlans,
  subscriptions,
  users,
} from "@/lib/db/schema";
import { addDays, todayIST } from "./membership";
import { nextMemberCode } from "./members";
import type { LeadValues } from "./lead-schema";

export type LeadRow = {
  id: string;
  name: string;
  phone: string;
  source: string | null;
  interest: string | null;
  temperature: string;
  stage: string;
  followUpDate: string | null;
  notes: string | null;
  createdAt: string;
};

export type LeadSummary = {
  byStage: Record<string, number>;
  followUps: number;
  total: number;
};

export async function listLeads(gymId: string): Promise<LeadRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: leads.id,
        name: leads.name,
        phone: leads.phone,
        source: leads.source,
        interest: leads.interest,
        temperature: leads.temperature,
        stage: leads.stage,
        followUpDate: leads.followUpDate,
        notes: leads.notes,
        createdAt: leads.createdAt,
      })
      .from(leads)
      .where(eq(leads.gymId, gymId))
      .orderBy(desc(leads.createdAt));

    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  });
}

export async function leadSummary(gymId: string): Promise<LeadSummary> {
  return withTenant(gymId, async (tx) => {
    const [rows, [followUpRow]] = await Promise.all([
      tx
        .select({ stage: leads.stage, c: sql<number>`count(*)::int` })
        .from(leads)
        .groupBy(leads.stage),
      tx
        .select({ c: sql<number>`count(*)::int` })
        .from(leads)
        .where(
          and(
            lte(leads.followUpDate, todayIST()),
            sql`${leads.stage} not in ('joined', 'lost')`
          )
        ),
    ]);

    const byStage: Record<string, number> = {};
    let total = 0;
    for (const r of rows) {
      byStage[r.stage] = r.c;
      total += r.c;
    }

    return { byStage, followUps: followUpRow?.c ?? 0, total };
  });
}

export async function createLead(
  gymId: string,
  input: LeadValues
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(leads)
      .values({
        gymId,
        name: input.name.trim(),
        phone: input.phone,
        source: input.source || null,
        interest: input.interest || null,
        temperature: input.temperature,
        followUpDate: input.followUpDate || null,
        notes: input.notes || null,
      })
      .returning({ id: leads.id });
    return { id: row.id };
  });
}

export async function moveLeadStage(
  gymId: string,
  leadId: string,
  stage: string
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [lead] = await tx
      .select({ stage: leads.stage, convertedMemberId: leads.convertedMemberId })
      .from(leads)
      .where(and(eq(leads.id, leadId), eq(leads.gymId, gymId)))
      .limit(1);
    if (!lead) throw new Error("Lead not found");
    // Terminal stages cannot be exited by a plain stage move, and the
    // conversion outcomes (joined / trial_done) may only be set by the
    // flows that actually create the member/subscription.
    if (lead.stage === "joined" || lead.stage === "lost") {
      throw new Error("This lead is closed. Create a fresh enquiry instead.");
    }
    if (stage === "joined" || stage === "trial_done") {
      throw new Error("This stage is set automatically when a trial or membership starts.");
    }
    await tx.update(leads).set({ stage: stage as never }).where(eq(leads.id, leadId));
    await tx.insert(leadActivities).values({
      leadId,
      type: "stage_change",
      note: `Stage → ${stage}`,
    });
  });
}

/**
 * Start free trial (E4): creates a trial member + 3-day subscription
 * (auto-creates a "Trial Pass" plan) and moves the lead to trial_done.
 */
export async function startTrial(
  gymId: string,
  leadId: string
): Promise<{ memberId: string }> {
  return withTenant(gymId, async (tx) => {
    const [lead] = await tx
      .select()
      .from(leads)
      .where(and(eq(leads.id, leadId), eq(leads.gymId, gymId)))
      .limit(1);
    if (!lead) throw new Error("Lead not found");
    if (lead.convertedMemberId) return { memberId: lead.convertedMemberId };
    if (lead.stage === "joined" || lead.stage === "lost") {
      throw new Error("A trial cannot be started for this lead");
    }

    // Ensure a free Trial Pass plan exists.
    let [trialPlan] = await tx
      .select()
      .from(membershipPlans)
      .where(eq(membershipPlans.name, "Trial Pass"))
      .limit(1);
    if (!trialPlan) {
      [trialPlan] = await tx
        .insert(membershipPlans)
        .values({
          gymId,
          name: "Trial Pass",
          type: "day_pass",
          durationDays: 3,
          price: "0",
          joiningFee: "0",
          gstPercent: "0",
        })
        .returning();
    }

    const [existingUser] = await tx
      .select({ id: users.id, role: users.role, isActive: users.isActive, gymId: users.gymId })
      .from(users)
      .where(eq(users.phone, lead.phone))
      .limit(1);
    // Never bind a trial membership to a privileged/other-gym account that
    // merely shares the (unverified) lead phone number.
    if (
      existingUser &&
      (existingUser.role !== "member" ||
        !existingUser.isActive ||
        (existingUser.gymId && existingUser.gymId !== gymId))
    ) {
      throw new Error("This phone belongs to an existing account that cannot start a trial. Please verify the number with the person directly.");
    }

    let userId = existingUser?.id;
    if (!userId) {
      const [created] = await tx
        .insert(users)
        .values({ gymId, name: lead.name, phone: lead.phone, role: "member" })
        .returning({ id: users.id });
      userId = created.id;
    }

    // One member record per user: a trial must never shadow an existing
    // membership for the same phone.
    const [alreadyMember] = await tx
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.userId, userId), eq(members.gymId, gymId), isNull(members.deletedAt)))
      .limit(1);
    if (alreadyMember) {
      throw new Error("This phone is already a member of this gym. Open the member profile instead.");
    }

    const memberCode = await nextMemberCode(tx, gymId);

    const [member] = await tx
      .insert(members)
      .values({
        userId,
        gymId,
        memberCode,
        status: "trial",
        joinedOn: todayIST(),
        source: lead.source,
        referredBy: null,
      })
      .returning({ id: members.id });

    const start = todayIST();
    await tx.insert(subscriptions).values({
      memberId: member.id,
      planId: trialPlan.id,
      start,
      end: addDays(start, 2),
      status: "active",
    });

    await tx
      .update(leads)
      .set({ stage: "trial_done", convertedMemberId: member.id })
      .where(eq(leads.id, leadId));

    await tx.insert(leadActivities).values({
      leadId,
      type: "trial_started",
      note: `Trial member ${memberCode} created (3 days)`,
    });

    return { memberId: member.id };
  });
}

export async function deleteLead(gymId: string, leadId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.delete(leads).where(and(eq(leads.id, leadId), eq(leads.gymId, gymId)));
  });
}
