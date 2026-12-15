import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  cashBook,
  dues,
  invoices,
  members,
  payments,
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
};

export type PaymentRow = {
  id: string;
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

const PAID_FOR_INVOICE = sql<string>`(
  select coalesce(sum(p.amount), 0)::text from payments p
  where p.invoice_id = invoices.id and p.status = 'paid'
)`;

export async function billingSummary(gymId: string): Promise<BillingSummary> {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    const dayStart = new Date(`${today}T00:00:00+05:30`);
    const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00+05:30`);

    const [todayRow] = await tx
      .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
      .from(payments)
      .where(and(gte(payments.paidAt, dayStart), eq(payments.status, "paid")));

    const [monthRow] = await tx
      .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
      .from(payments)
      .where(and(gte(payments.paidAt, monthStart), eq(payments.status, "paid")));

    const [duesRow] = await tx
      .select({
        v: sql<string>`coalesce(sum(${dues.amount}), 0)::text`,
        c: sql<number>`count(*)::int`,
      })
      .from(dues)
      .where(eq(dues.status, "pending"));

    return {
      todayCollection: Number(todayRow?.v ?? 0),
      monthCollection: Number(monthRow?.v ?? 0),
      duesPending: Number(duesRow?.v ?? 0),
      duesCount: duesRow?.c ?? 0,
    };
  });
}

export async function listDues(gymId: string): Promise<DueRow[]> {
  return withTenant(gymId, async (tx) => {
    return tx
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
  });
}

export async function listRecentPayments(gymId: string): Promise<PaymentRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: payments.id,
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
  return withTenant(gymId, async (tx) => {
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(eq(invoices.id, input.invoiceId))
      .limit(1);

    if (!invoice) throw new BillingError("Invoice not found");
    if (!(input.amount > 0)) throw new BillingError("Amount must be greater than 0");

    const [paidRow] = await tx
      .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
      .from(payments)
      .where(and(eq(payments.invoiceId, invoice.id), eq(payments.status, "paid")));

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
}

export type InvoiceDetail = {
  id: string;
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
    const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
    if (!invoice) return null;

    const [member] = await tx
      .select({ name: users.name, phone: users.phone })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(members.id, invoice.memberId))
      .limit(1);

    const pays = await tx
      .select()
      .from(payments)
      .where(eq(payments.invoiceId, invoiceId))
      .orderBy(asc(payments.paidAt));

    const itemsRaw = Array.isArray(invoice.itemsJson)
      ? (invoice.itemsJson as { desc: string; amount: number }[])
      : [];

    return {
      id: invoice.id,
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
