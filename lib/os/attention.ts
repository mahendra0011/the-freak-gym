import { eq, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { members, users } from "@/lib/db/schema";
import { listAbsentMembers } from "./attendance";
import { listDues } from "./billing";
import { listMembers } from "./members";
import { daysBetween, todayIST } from "./membership";
import { formatINR } from "./format";

/**
 * Needs Attention rules engine (T4) — deterministic rules, no AI:
 * absent 3+ days · dues overdue 7+ days · expiring in 5 days · expired plans.
 */

export type AttentionItem = {
  memberId: string;
  name: string;
  phone: string | null;
  reason: string;
  actionLabel: string;
  href: string;
  tone: "amber" | "red" | "green" | "blue";
  kind: "absent" | "dues" | "expiring" | "expired";
};

export async function getAttentionItems(gymId: string): Promise<AttentionItem[]> {
  const today = todayIST();
  const items: AttentionItem[] = [];

  const [absent, dues, memberRows] = await Promise.all([
    listAbsentMembers(gymId, 3),
    listDues(gymId),
    listMembers(gymId),
  ]);

  for (const a of absent.slice(0, 8)) {
    items.push({
      memberId: a.id,
      name: a.name,
      phone: a.phone,
      reason:
        a.daysSince === null
          ? "No check-in yet"
          : `${a.daysSince} days absent`,
      actionLabel: "WhatsApp nudge",
      href: "/owner/attendance",
      tone: "amber",
      kind: "absent",
    });
  }

  for (const d of dues) {
    const overdue = daysBetween(d.dueDate, today);
    if (overdue >= 7) {
      items.push({
        memberId: d.invoiceId,
        name: d.memberName,
        phone: d.phone,
        reason: `${formatINR(Math.max(0, Number(d.total) - Number(d.paid)))} dues · ${overdue} days overdue`,
        actionLabel: "Collect / Call",
        href: "/owner/billing",
        tone: "red",
        kind: "dues",
      });
    }
  }

  for (const m of memberRows) {
    if (!m.planEnd) continue;
    const left = daysBetween(today, m.planEnd);
    if (left >= 0 && left <= 5) {
      items.push({
        memberId: m.id,
        name: m.name,
        phone: m.phone,
        reason: `Plan expires in ${left} days (${m.memberCode})`,
        actionLabel: "Renewal offer",
        href: "/owner/billing",
        tone: "green",
        kind: "expiring",
      });
    } else if (left < 0) {
      items.push({
        memberId: m.id,
        name: m.name,
        phone: m.phone,
        reason: `Plan expired ${Math.abs(left)} days ago (${m.memberCode})`,
        actionLabel: "Win-back",
        href: "/owner/messages",
        tone: "blue",
        kind: "expired",
      });
    }
  }

  return items.slice(0, 30);
}

export async function memberWhatsAppPhone(  gymId: string,
  memberId: string
): Promise<string | null> {
  void gymId;
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ phone: users.phone })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.id, memberId))
      .limit(1);
    return row?.phone ?? null;
  });
}

export type BirthdayRow = { memberId: string; name: string; phone: string | null; memberCode: string };

export async function getBirthdaysToday(gymId: string): Promise<BirthdayRow[]> {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    return tx
      .select({
        memberId: members.id,
        name: users.name,
        phone: users.phone,
        memberCode: members.memberCode,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        sql`to_char(${users.dob}, 'MM-DD') = ${today.slice(5)} and ${members.status} = 'active'`
      );
  });
}
