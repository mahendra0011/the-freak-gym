import { cache } from "react";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  cashBook,
  dues,
  invoices,
  membershipPlans,
  members,
  payments,
  subscriptions,
  users,
} from "@/lib/db/schema";
import type { paymentModeEnum } from "@/lib/db/schema";
import { todayIST } from "./membership";

export type PaymentMode = (typeof paymentModeEnum.enumValues)[number];

export class BillingError extends Error {}

export type DueRow = {
  id: string;
  invoiceId: string;
  invoiceNo: string;
  memberName: string;
  phone: string | null;
  amount: string;
  paid: string;
  total: string;
  dueDate: string;
  status: string;
  /** Remaining on this installment after allocating invoice-level paid (oldest first). */
  balance: string;
};

export type PaymentRow = {
  id: string;
  invoiceId: string | null;
  amount: string;
  mode: string;
  paidAt: string;
  memberName: string;
  invoiceNo: string | null;
};

export type InvoiceRow = {
  id: string;
  invoiceNo: string;
  memberName: string;
  total: string;
  paid: string;
  status: string;
  issuedAt: string;
};

export type BillingSummary = {
  todayCollection: number;
  monthCollection: number;
  duesPending: number;
  duesCount: number;
};

export type MemberPaymentRow = {
  id: string;
  invoiceId: string | null;
  amount: string;
  mode: string;
  status: string;
  paidAt: string;
  invoiceNo: string | null;
};

export type MemberPlanRow = {
  id: string;
  planName: string;
  start: string;
  end: string;
  status: string;
  frozenDays: number;
};

export type PayableInvoice = {
  invoiceId: string;
  invoiceNo: string;
  total: number;
  paid: number;
  remaining: number;
};

/**
 * The member's oldest invoice that still has a balance — the one they can pay
 * online from the member app. Returns null when nothing is pending.
 */
export async function getMemberPayableInvoice(
  gymId: string,
  memberId: string
): Promise<PayableInvoice | null> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: invoices.id,
        invoiceNo: invoices.invoiceNo,
        total: invoices.total,
        paid: sql<string>`(
          select coalesce(sum(p.amount), 0)::text from payments p
          where p.invoice_id = invoices.id and p.status in ('paid','refunded')
        )`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.memberId, memberId),
          inArray(invoices.status, ["issued", "partially_paid"])
        )
      )
      .orderBy(asc(invoices.issuedAt))
      .limit(10);

    for (const row of rows) {
      const total = Number(row.total);
      const paid = Number(row.paid);
      const remaining = Math.round((total - paid) * 100) / 100;
      if (remaining > 0.01) {
        return {
          invoiceId: row.id,
          invoiceNo: row.invoiceNo,
          total,
          paid,
          remaining,
        };
      }
    }
    return null;
  });
}

/** Payment receipts for one member (member app history screen). */
export async function listMemberPayments(
  gymId: string,
  memberId: string,
  limit = 25
): Promise<MemberPaymentRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: payments.id,
        amount: payments.amount,
        mode: payments.mode,
        status: payments.status,
        paidAt: payments.paidAt,
        invoiceId: payments.invoiceId,
        invoiceNo: invoices.invoiceNo,
      })
      .from(payments)
      .leftJoin(invoices, eq(invoices.id, payments.invoiceId))
      .where(eq(payments.memberId, memberId))
      .orderBy(desc(payments.paidAt))
      .limit(limit);

    return rows.map((r) => ({
      id: r.id,
      invoiceId: r.invoiceId ?? null,
      amount: r.amount,
      mode: r.mode,
      status: r.status,
      paidAt: r.paidAt.toISOString(),
      invoiceNo: r.invoiceNo ?? null,
    }));
  });
}

/** Plan timeline (past and current subscriptions) for one member. */
export async function listMemberPlans(
  gymId: string,
  memberId: string,
  limit = 12
): Promise<MemberPlanRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: subscriptions.id,
        planName: membershipPlans.name,
        start: subscriptions.start,
        end: subscriptions.end,
        status: subscriptions.status,
        frozenDays: subscriptions.frozenDays,
      })
      .from(subscriptions)
      .innerJoin(membershipPlans, eq(membershipPlans.id, subscriptions.planId))
      .where(eq(subscriptions.memberId, memberId))
      .orderBy(desc(subscriptions.start))
      .limit(limit);

    return rows;
  });
}

export type PlanEventRow = {
  id: string;
  memberName: string;
  action: string;
  date: string;
};

/** Latest subscription/plan events across the gym (owner history screen). */
export async function listRecentPlanEvents(
  gymId: string,
  limit = 20
): Promise<PlanEventRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: subscriptions.id,
        memberName: users.name,
        planName: membershipPlans.name,
        start: subscriptions.start,
        status: subscriptions.status,
        frozenDays: subscriptions.frozenDays,
      })
      .from(subscriptions)
      .innerJoin(members, eq(members.id, subscriptions.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .innerJoin(membershipPlans, eq(membershipPlans.id, subscriptions.planId))
      .orderBy(desc(subscriptions.createdAt))
      .limit(limit);

    return rows.map((r) => {
      const label =
        r.status === "frozen"
          ? `Frozen for ${r.frozenDays} days`
          : r.status === "active"
            ? `${r.planName} started`
            : r.status === "expired"
              ? `${r.planName} expired`
              : `${r.planName} cancelled`;
      return {
        id: r.id,
        memberName: r.memberName ?? "Member",
        action: label,
        date: r.start,
      };
    });
  });
}

const PAID_FOR_INVOICE = sql<string>`(
  select coalesce(sum(p.amount), 0)::text from payments p
  where p.invoice_id = invoices.id and p.status in ('paid','refunded')
)`;

export async function billingSummary(gymId: string): Promise<BillingSummary> {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    const dayStart = new Date(`${today}T00:00:00+05:30`);
    const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00+05:30`);

    const [[todayRow], [monthRow], [duesRow]] = await Promise.all([
      tx
        .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
        .from(payments)
        .where(and(gte(payments.paidAt, dayStart), eq(payments.status, "paid"))),
      tx
        .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
        .from(payments)
        .where(and(gte(payments.paidAt, monthStart), eq(payments.status, "paid"))),
      tx
        .select({
          v: sql<string>`coalesce(sum(${dues.amount}), 0)::text`,
          c: sql<number>`count(*)::int`,
        })
        .from(dues)
        .where(eq(dues.status, "pending")),
    ]);

    return {
      todayCollection: Number(todayRow?.v ?? 0),
      monthCollection: Number(monthRow?.v ?? 0),
      duesPending: Number(duesRow?.v ?? 0),
      duesCount: duesRow?.c ?? 0,
    };
  });
}

export const listDues = cache(async function listDues(gymId: string): Promise<DueRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: dues.id,
        invoiceId: dues.invoiceId,
        invoiceNo: invoices.invoiceNo,
        memberName: users.name,
        phone: users.phone,
        amount: dues.amount,
        paid: PAID_FOR_INVOICE,
        total: invoices.total,
        dueDate: dues.dueDate,
        status: dues.status,
      })
      .from(dues)
      .innerJoin(invoices, eq(invoices.id, dues.invoiceId))
      .innerJoin(members, eq(members.id, invoices.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(dues.status, "pending"))
      .orderBy(asc(dues.dueDate));

    // `paid` is invoice-level, so subtracting it from every installment row
    // double-counts. Allocate it over the pending installments (oldest first)
    // and expose each row's real remaining balance.
    const paidLeft = new Map<string, number>();
    for (const r of rows) if (!paidLeft.has(r.invoiceId)) paidLeft.set(r.invoiceId, Number(r.paid));
    return rows.map((r) => {
      const left = paidLeft.get(r.invoiceId) ?? 0;
      const allocated = Math.min(left, Number(r.amount));
      paidLeft.set(r.invoiceId, left - allocated);
      return { ...r, balance: Math.max(0, Number(r.amount) - allocated).toFixed(2) };
    });
  });
});

export async function listRecentPayments(gymId: string): Promise<PaymentRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: payments.id,
        invoiceId: payments.invoiceId,
        amount: payments.amount,
        mode: payments.mode,
        paidAt: payments.paidAt,
        memberName: users.name,
        invoiceNo: invoices.invoiceNo,
      })
      .from(payments)
      .innerJoin(members, eq(members.id, payments.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .leftJoin(invoices, eq(invoices.id, payments.invoiceId))
      .orderBy(desc(payments.paidAt))
      .limit(25);

    return rows.map((r) => ({ ...r, paidAt: r.paidAt.toISOString() }));
  });
}

export async function listInvoices(gymId: string): Promise<InvoiceRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: invoices.id,
        invoiceNo: invoices.invoiceNo,
        memberName: users.name,
        total: invoices.total,
        paid: PAID_FOR_INVOICE,
        status: invoices.status,
        issuedAt: invoices.issuedAt,
      })
      .from(invoices)
      .innerJoin(members, eq(members.id, invoices.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .orderBy(desc(invoices.issuedAt))
      .limit(50);

    return rows.map((r) => ({ ...r, issuedAt: r.issuedAt.toISOString() }));
  });
}

export async function recordPayment(  gymId: string,
  staffId: string,
  input: { invoiceId: string; amount: number; mode: PaymentMode }
): Promise<{ invoiceNo: string }> {
  const result = await withTenant(gymId, async (tx) => {
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, input.invoiceId), eq(invoices.gymId, gymId)))
      .limit(1)
      .for("update");

    if (!invoice) throw new BillingError("Invoice not found");
    if (invoice.status !== "issued" && invoice.status !== "partially_paid") {
      throw new BillingError("Invoice is not payable");
    }
    if (!(input.amount > 0)) throw new BillingError("Amount must be greater than 0");

    const [paidRow] = await tx
      .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
      .from(payments)
      .where(
        and(
          eq(payments.invoiceId, invoice.id),
          inArray(payments.status, ["paid", "refunded"])
        )
      );

    const alreadyPaid = Number(paidRow?.v ?? 0);
    const total = Number(invoice.total);
    const remaining = Math.max(0, total - alreadyPaid);

    if (input.amount > remaining + 0.01) {
      throw new BillingError(`Amount ₹${remaining.toFixed(0)} is more than the remaining balance`);
    }

    await tx.insert(payments).values({
      invoiceId: invoice.id,
      memberId: invoice.memberId,
      amount: input.amount.toFixed(2),
      mode: input.mode,
      receivedBy: staffId,
      status: "paid",
    });

    const newPaid = alreadyPaid + input.amount;
    const fullyPaid = newPaid >= total - 0.01;

    await tx
      .update(invoices)
      .set({ status: fullyPaid ? "paid" : "partially_paid" })
      .where(eq(invoices.id, invoice.id));

    if (fullyPaid) {
      await tx.update(dues).set({ status: "paid" }).where(eq(dues.invoiceId, invoice.id));
    }

    // Cash book: keep the day's cash in sync for cash payments.
    if (input.mode === "cash") {
      const today = todayIST();
      const [book] = await tx
        .select()
        .from(cashBook)
        .where(and(eq(cashBook.gymId, gymId), eq(cashBook.date, today)))
        .limit(1);

      if (book) {
        await tx
          .update(cashBook)
          .set({ closing: (Number(book.closing) + input.amount).toFixed(2) })
          .where(eq(cashBook.id, book.id));
      } else {
        await tx.insert(cashBook).values({
          gymId,
          date: today,
          opening: "0",
          closing: input.amount.toFixed(2),
        });
      }
    }

    return { invoiceNo: invoice.invoiceNo };
  });
  // Committed: send the member their invoice on WhatsApp (never throws).
  void notifyInvoice(gymId, input.invoiceId, input.amount);
  return result;
}

function parseInvoiceItems(raw: unknown): { desc: string; amount: number }[] {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.map((entry) => {
    const obj = (entry ?? {}) as Record<string, unknown>;
    const desc =
      (typeof obj.desc === "string" && obj.desc.trim()) ||
      (typeof obj.label === "string" && obj.label.trim()) ||
      (typeof obj.name === "string" && obj.name.trim()) ||
      (typeof obj.title === "string" && obj.title.trim()) ||
      "Gym Membership";
    return { desc, amount: Number(obj.amount ?? 0) };
  });
}

export type InvoiceDetail = {
  id: string;
  memberId: string;
  memberCode: string;
  invoiceNo: string;
  memberName: string;
  phone: string | null;
  items: { desc: string; amount: number }[];
  subtotal: string;
  discount: string;
  gst: string;
  total: string;
  paid: number;
  status: string;
  issuedAt: string;
  payments: { amount: string; mode: string; paidAt: string }[];
};

export async function getInvoiceById(
  gymId: string,
  invoiceId: string
): Promise<InvoiceDetail | null> {
  return withTenant(gymId, async (tx) => {
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.gymId, gymId)))
      .limit(1);
    if (!invoice) return null;

    const [member] = await tx
      .select({ memberCode: members.memberCode, name: users.name, phone: users.phone })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.id, invoice.memberId))
      .limit(1);

    const pays = await tx
      .select()
      .from(payments)
      .where(eq(payments.invoiceId, invoiceId))
      .orderBy(asc(payments.paidAt));

    const itemsRaw = parseInvoiceItems(invoice.itemsJson);

    return {
      id: invoice.id,
      memberId: invoice.memberId,
      memberCode: member?.memberCode ?? "—",
      invoiceNo: invoice.invoiceNo,
      memberName: member?.name ?? "Member",
      phone: member?.phone ?? null,
      items: itemsRaw,
      subtotal: invoice.subtotal,
      discount: invoice.discount,
      gst: invoice.gst,
      total: invoice.total,
      paid: pays.filter((p) => p.status === "paid").reduce((a, p) => a + Number(p.amount), 0),
      status: invoice.status,
      issuedAt: invoice.issuedAt.toISOString(),
      payments: pays.map((p) => ({
        amount: p.amount,
        mode: p.mode,
        paidAt: p.paidAt.toISOString(),
      })),
    };
  });
}

export type PaymentDetail = {
  id: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  phone: string | null;
  amount: number;
  mode: string;
  status: string;
  txnId: string | null;
  providerRef: string | null;
  paidAt: string;
  invoiceId: string | null;
  invoiceNo: string | null;
  invoiceTotal: number | null;
  invoicePaid: number | null;
  items: { desc: string; amount: number }[];
};

export async function getPaymentById(
  gymId: string,
  paymentId: string
): Promise<PaymentDetail | null> {
  return withTenant(gymId, async (tx) => {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);
    if (!payment) return null;
    if (!payment.invoiceId) return null;
    const [invCheck] = await tx
      .select({ id: invoices.id })
      .from(invoices)
      .where(and(eq(invoices.id, payment.invoiceId), eq(invoices.gymId, gymId)))
      .limit(1);
    if (!invCheck) return null;

    const [member] = await tx
      .select({
        memberCode: members.memberCode,
        name: users.name,
        phone: users.phone,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.id, payment.memberId))
      .limit(1);

    let invoiceNo: string | null = null;
    let invoiceTotal: number | null = null;
    let invoicePaid: number | null = null;
    let items: { desc: string; amount: number }[] = [];

    if (payment.invoiceId) {
      const [inv] = await tx
        .select()
        .from(invoices)
        .where(eq(invoices.id, payment.invoiceId))
        .limit(1);
      if (inv) {
        invoiceNo = inv.invoiceNo;
        invoiceTotal = Number(inv.total);
        items = parseInvoiceItems(inv.itemsJson);
        const allInvPays = await tx
          .select({ amount: payments.amount, status: payments.status })
          .from(payments)
          .where(eq(payments.invoiceId, inv.id));
        invoicePaid = allInvPays
          .filter((p) => p.status === "paid")
          .reduce((s, p) => s + Number(p.amount), 0);
      }
    }

    return {
      id: payment.id,
      memberId: payment.memberId,
      memberName: member?.name ?? "Member",
      memberCode: member?.memberCode ?? "—",
      phone: member?.phone ?? null,
      amount: Number(payment.amount),
      mode: payment.mode,
      status: payment.status,
      txnId: payment.txnId,
      providerRef: payment.providerRef,
      paidAt: payment.paidAt.toISOString(),
      invoiceId: payment.invoiceId,
      invoiceNo,
      invoiceTotal,
      invoicePaid,
      items,
    };
  });
}

/** Fire-and-forget WhatsApp invoice. Lazy import keeps the PDF renderer out of this module's graph and avoids an import cycle. */
function notifyInvoice(gymId: string, invoiceId: string, paid: number): void {
  void import("./invoice-share")
    .then((m) => m.sendInvoiceWhatsApp(gymId, invoiceId, paid))
    .catch((err) => console.error("[invoice-share] load failed:", (err as Error)?.message));
}
