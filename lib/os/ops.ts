import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  cashBook,
  dues,
  chatMessages,
  chatThreads,
  checklistRuns,
  creditNotes,
  invoices,
  lockers,
  members,
  payments,
  products,
  purchases,
  purchaseItems,
  saleItems,
  salePayments,
  sales,
  shiftRoster,
  shifts,
  staff,
  staffAttendance,
  suppliers,
  tasks,
  users,
} from "@/lib/db/schema";
import { todayIST } from "./membership";
import { CHECKLIST_ITEMS } from "./ops-types";
import type { StaffAttendanceRow, TaskRow } from "./ops-types";

export { CHECKLIST_ITEMS };
export type { StaffAttendanceRow, TaskRow };

export class OpsError extends Error {}

/* ------------------------------------------------------------------ */
/* Chat (C7)                                                           */
/* ------------------------------------------------------------------ */

export type ChatMessageRow = {
  id: string;
  senderRole: string;
  body: string;
  createdAt: string;
  mine: boolean;
};

export async function getOrCreateThread(
  gymId: string,
  memberId: string
): Promise<string> {
  return withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select({ id: chatThreads.id })
      .from(chatThreads)
      .where(and(eq(chatThreads.gymId, gymId), eq(chatThreads.memberId, memberId)))
      .limit(1);
    if (existing) return existing.id;

    const [row] = await tx
      .insert(chatThreads)
      .values({ gymId, memberId })
      .returning({ id: chatThreads.id });
    return row.id;
  });
}

export async function listThreadMessages(
  gymId: string,
  threadId: string,
  viewerUserId: string
): Promise<ChatMessageRow[]> {
  return withTenant(gymId, async (tx) => {
    const [thread] = await tx
      .select({ id: chatThreads.id })
      .from(chatThreads)
      .where(and(eq(chatThreads.id, threadId), eq(chatThreads.gymId, gymId)))
      .limit(1);
    if (!thread) return [];
    const rows = await tx
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.threadId, threadId))
      .orderBy(asc(chatMessages.createdAt))
      .limit(100);
    return rows.map((r) => ({
      id: r.id,
      senderRole: r.senderRole,
      body: r.body,
      createdAt: r.createdAt.toISOString(),
      mine: r.senderId === viewerUserId,
    }));
  });
}

export async function sendChatMessage(
  gymId: string,
  threadId: string,
  senderId: string,
  senderRole: string,
  body: string
): Promise<void> {
  if (!body.trim()) throw new OpsError("Message cannot be empty");
  await withTenant(gymId, async (tx) => {
    const [thread] = await tx
      .select({ id: chatThreads.id })
      .from(chatThreads)
      .where(and(eq(chatThreads.id, threadId), eq(chatThreads.gymId, gymId)))
      .limit(1);
    if (!thread) throw new OpsError("Thread not found");
    await tx.insert(chatMessages).values({
      threadId,
      senderId,
      senderRole,
      body: body.trim().slice(0, 2000),
    });
  });
}

export type ThreadSummary = {
  threadId: string;
  memberId: string;
  memberName: string;
  lastBody: string | null;
  lastAt: string | null;
};

export async function listThreadsForOwner(gymId: string): Promise<ThreadSummary[]> {
  return withTenant(gymId, async (tx) => {
    const threads = await tx
      .select({ id: chatThreads.id, memberId: chatThreads.memberId, name: users.name })
      .from(chatThreads)
      .innerJoin(members, eq(members.id, chatThreads.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .where(eq(chatThreads.gymId, gymId))
      .orderBy(desc(chatThreads.createdAt));

    const out: ThreadSummary[] = [];
    for (const t of threads) {
      const [last] = await tx
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.threadId, t.id))
        .orderBy(desc(chatMessages.createdAt))
        .limit(1);
      out.push({
        threadId: t.id,
        memberId: t.memberId,
        memberName: t.name,
        lastBody: last?.body ?? null,
        lastAt: last ? last.createdAt.toISOString() : null,
      });
    }
    return out;
  });
}

export async function threadForMember(
  gymId: string,
  memberId: string
): Promise<string | null> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ id: chatThreads.id })
      .from(chatThreads)
      .where(and(eq(chatThreads.gymId, gymId), eq(chatThreads.memberId, memberId)))
      .limit(1);
    return row?.id ?? null;
  });
}

/* ------------------------------------------------------------------ */
/* Tasks (S6) + daily checklist (S5)                                   */
/* ------------------------------------------------------------------ */

export async function listTasks(gymId: string): Promise<TaskRow[]> {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: tasks.id,
        title: tasks.title,
        assigneeName: users.name,
        dueDate: tasks.dueDate,
        status: tasks.status,
      })
      .from(tasks)
      .leftJoin(staff, eq(staff.id, tasks.assigneeId))
      .leftJoin(users, eq(users.id, staff.userId))
      .where(eq(tasks.gymId, gymId))
      .orderBy(asc(tasks.dueDate), desc(tasks.createdAt));
  });
}

export async function createTask(
  gymId: string,
  input: { title: string; assigneeId?: string; dueDate?: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.insert(tasks).values({
      gymId,
      title: input.title.trim(),
      assigneeId: input.assigneeId || null,
      dueDate: input.dueDate || null,
    });
  });
}

export async function completeTask(gymId: string, taskId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const done = await tx
      .update(tasks)
      .set({ status: "done" })
      .where(and(eq(tasks.id, taskId), eq(tasks.gymId, gymId)))
      .returning({ id: tasks.id });
    if (!done.length) throw new OpsError("Task not found");
  });
}

export async function getTodayChecklist(
  gymId: string
): Promise<Record<string, boolean>> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ doneJson: checklistRuns.doneJson })
      .from(checklistRuns)
      .where(and(eq(checklistRuns.gymId, gymId), eq(checklistRuns.date, todayIST())))
      .limit(1);
    const done = (row?.doneJson ?? {}) as Record<string, unknown>;
    const out: Record<string, boolean> = {};
    for (const item of CHECKLIST_ITEMS) out[item.key] = done[item.key] === true;
    return out;
  });
}

export async function saveChecklist(
  gymId: string,
  userId: string,
  done: Record<string, boolean>
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const today = todayIST();
    const [existing] = await tx
      .select({ id: checklistRuns.id })
      .from(checklistRuns)
      .where(and(eq(checklistRuns.gymId, gymId), eq(checklistRuns.date, today)))
      .limit(1);

    if (existing) {
      await tx
        .update(checklistRuns)
        .set({ doneJson: done, byUserId: userId })
        .where(eq(checklistRuns.id, existing.id));
    } else {
      await tx.insert(checklistRuns).values({ gymId, date: today, doneJson: done, byUserId: userId });
    }
  });
}

/* ------------------------------------------------------------------ */
/* Staff attendance (A11)                                              */
/* ------------------------------------------------------------------ */

export async function listTodayStaffAttendance(gymId: string): Promise<StaffAttendanceRow[]> {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    const rows = await tx
      .select({ staffId: staff.id, name: users.name })
      .from(staff)
      .innerJoin(users, eq(users.id, staff.userId));

    const out: StaffAttendanceRow[] = [];
    for (const r of rows) {
      const [att] = await tx
        .select()
        .from(staffAttendance)
        .where(
          and(
            eq(staffAttendance.staffId, r.staffId),
            sql`(${staffAttendance.inAt} at time zone 'Asia/Kolkata')::date = ${today}::date`
          )
        )
        .orderBy(desc(staffAttendance.inAt))
        .limit(1);
      out.push({
        staffId: r.staffId,
        name: r.name,
        inAt: att ? att.inAt.toISOString() : null,
        outAt: att?.outAt ? att.outAt.toISOString() : null,
      });
    }
    return out;
  });
}

export async function staffCheckIn(gymId: string, staffId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const today = todayIST();
    const [open] = await tx
      .select({ id: staffAttendance.id })
      .from(staffAttendance)
      .where(
        and(
          eq(staffAttendance.staffId, staffId),
          sql`(${staffAttendance.inAt} at time zone 'Asia/Kolkata')::date = ${today}::date`,
          sql`${staffAttendance.outAt} is null`
        )
      )
      .limit(1);
    if (open) throw new OpsError("Already checked in");

    // Late calculation against today's rostered shift (if any).
    const [ros] = await tx
      .select({ start: shifts.startTime, grace: shifts.graceMinutes })
      .from(shiftRoster)
      .leftJoin(shifts, eq(shifts.id, shiftRoster.shiftId))
      .where(and(eq(shiftRoster.staffId, staffId), eq(shiftRoster.workDate, today)))
      .limit(1);

    let lateMinutes = 0;
    if (ros?.start) {
      const nowIst = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
      const [h, m] = ros.start.split(":").map(Number);
      const shiftStart = new Date(nowIst);
      shiftStart.setHours(h, m + (ros.grace ?? 0), 0, 0);
      lateMinutes = Math.max(0, Math.round((nowIst.getTime() - shiftStart.getTime()) / 60_000));
    }

    await tx.insert(staffAttendance).values({
      gymId,
      staffId,
      workDate: today,
      status: lateMinutes > 0 ? "late" : "present",
      lateMinutes,
      method: "app",
    });
  });
}

export async function staffCheckOut(gymId: string, staffId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const today = todayIST();
    const [open] = await tx
      .select({ id: staffAttendance.id, inAt: staffAttendance.inAt })
      .from(staffAttendance)
      .where(
        and(
          eq(staffAttendance.staffId, staffId),
          sql`(${staffAttendance.inAt} at time zone 'Asia/Kolkata')::date = ${today}::date`,
          sql`${staffAttendance.outAt} is null`
        )
      )
      .limit(1);
    if (!open) throw new OpsError("No open check-in found");

    const [ros] = await tx
      .select({ end: shifts.endTime })
      .from(shiftRoster)
      .leftJoin(shifts, eq(shifts.id, shiftRoster.shiftId))
      .where(and(eq(shiftRoster.staffId, staffId), eq(shiftRoster.workDate, today)))
      .limit(1);

    let overtimeMinutes = 0;
    const outAt = new Date();
    if (ros?.end) {
      const nowIst = new Date(outAt.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
      const [h, m] = ros.end.split(":").map(Number);
      const shiftEnd = new Date(nowIst);
      shiftEnd.setHours(h, m, 0, 0);
      overtimeMinutes = Math.max(0, Math.round((nowIst.getTime() - shiftEnd.getTime()) / 60_000));
    }

    await tx
      .update(staffAttendance)
      .set({ outAt, overtimeMinutes, updatedAt: new Date() })
      .where(eq(staffAttendance.id, open.id));
  });
}

export async function staffIdForUser(gymId: string, userId: string): Promise<string | null> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ id: staff.id })
      .from(staff)
      .where(and(eq(staff.gymId, gymId), eq(staff.userId, userId)))
      .limit(1);
    return row?.id ?? null;
  });
}

/* ------------------------------------------------------------------ */
/* Lockers assign/release (I3) + POS sale (I4) + purchases (I5)        */
/* ------------------------------------------------------------------ */

export async function assignLocker(
  gymId: string,
  lockerId: string,
  memberId: string,
  dueDate?: string
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [member] = await tx
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1);
    if (!member) throw new OpsError("Member not found");
    const updated = await tx
      .update(lockers)
      .set({ memberId, status: "occupied", dueDate: dueDate || null })
      .where(
        and(
          eq(lockers.id, lockerId),
          eq(lockers.gymId, gymId),
          eq(lockers.status, "free")
        )
      )
      .returning({ id: lockers.id });
    if (!updated.length) throw new OpsError("Locker is not available");
  });
}

export async function releaseLocker(gymId: string, lockerId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(lockers)
      .set({ memberId: null, status: "free", dueDate: null })
      .where(and(eq(lockers.id, lockerId), eq(lockers.gymId, gymId)))
      .returning({ id: lockers.id });
    if (!updated.length) throw new OpsError("Locker not found");
  });
}

export async function sellProduct(
  gymId: string,
  staffUserId: string,
  input: { productId: string; qty: number; mode: "cash" | "upi" | "card"; memberId?: string }
): Promise<{ total: number }> {
  return withTenant(gymId, async (tx) => {
    const [product] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, input.productId), eq(products.gymId, gymId)))
      .limit(1)
      .for("update");
    if (!product) throw new OpsError("Product not found");
    if (Number(product.stock) < input.qty) throw new OpsError("Insufficient stock");

    const unitPrice = Number(product.sellingPrice) > 0 ? Number(product.sellingPrice) : Number(product.mrp);
    const total = unitPrice * input.qty;
    const invoiceNo = `LEG-${Date.now().toString(36).toUpperCase()}`;
    const [sale] = await tx
      .insert(sales)
      .values({
        gymId,
        memberId: input.memberId || null,
        invoiceNo,
        subtotal: total.toFixed(2),
        taxableValue: total.toFixed(2),
        total: total.toFixed(2),
        paid: total.toFixed(2),
        status: "paid",
        createdBy: staffUserId,
      })
      .returning({ id: sales.id });

    await tx.insert(saleItems).values({
      saleId: sale.id,
      productId: product.id,
      qty: String(input.qty),
      price: unitPrice.toFixed(2),
      productName: product.name,
      lineTotal: total.toFixed(2),
    });

    await tx.insert(salePayments).values({
      gymId,
      saleId: sale.id,
      mode: input.mode,
      amount: total.toFixed(2),
      receivedBy: staffUserId,
    });

    const decremented = await tx
      .update(products)
      .set({ stock: sql`${products.stock} - ${input.qty}` })
      .where(
        and(
          eq(products.id, product.id),
          eq(products.gymId, gymId),
          sql`${products.stock} >= ${input.qty}`
        )
      )
      .returning({ id: products.id });
    if (!decremented.length) throw new OpsError("Insufficient stock");

    return { total };
  });
}

export type SupplierRow = { id: string; name: string; phone: string | null };

export type SupplierPayableRow = SupplierRow & {
  purchasesCount: number;
  purchasesTotal: number;
  lastPurchase: string | null;
};

/** Suppliers with purchase totals (payable view: stock received, qty × cost). */
export async function listSupplierPayables(gymId: string): Promise<SupplierPayableRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(suppliers)
      .where(eq(suppliers.gymId, gymId))
      .orderBy(asc(suppliers.name));
    const buys = await tx
      .select({
        supplierId: purchases.supplierId,
        total: purchases.total,
        date: purchases.purchaseDate,
      })
      .from(purchases)
      .where(and(eq(purchases.gymId, gymId), isNull(purchases.deletedAt)))
      .orderBy(desc(purchases.purchaseDate));
    return rows.map((s) => {
      const mine = buys.filter((b) => b.supplierId === s.id);
      return {
        id: s.id,
        name: s.name,
        phone: s.phone,
        purchasesCount: mine.length,
        purchasesTotal: mine.reduce((a, b) => a + Number(b.total), 0),
        lastPurchase: mine[0]?.date ?? null,
      };
    });
  });
}

export async function listSuppliers(gymId: string): Promise<SupplierRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.gymId, gymId), isNull(suppliers.deletedAt)))
      .orderBy(asc(suppliers.name));
    return rows.map((r) => ({ id: r.id, name: r.name, phone: r.phone }));
  });
}

export async function createSupplier(
  gymId: string,
  input: { name: string; phone?: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.insert(suppliers).values({ gymId, name: input.name.trim(), phone: input.phone?.trim() || null });
  });
}

export async function recordPurchase(
  gymId: string,
  input: { supplierId?: string; productId: string; qty: number; cost: number; date?: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [product] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, input.productId), eq(products.gymId, gymId)))
      .limit(1);
    if (!product) throw new OpsError("Product not found");

    let supplierId = input.supplierId || null;
    if (!supplierId) {
      const [sup] = await tx
        .insert(suppliers)
        .values({ gymId, name: "Walk-in vendor" })
        .returning({ id: suppliers.id });
      supplierId = sup.id;
    }
    const total = input.cost * input.qty;
    const pDate = input.date || todayIST();
    const [purchase] = await tx
      .insert(purchases)
      .values({
        gymId,
        purchaseNo: `LEG-${Date.now().toString(36).toUpperCase()}`,
        supplierId,
        purchaseDate: pDate,
        subtotal: total.toFixed(2),
        taxableValue: total.toFixed(2),
        total: total.toFixed(2),
        paid: total.toFixed(2),
        status: "received",
      })
      .returning({ id: purchases.id });
    await tx.insert(purchaseItems).values({
      gymId,
      purchaseId: purchase.id,
      productId: product.id,
      qty: String(input.qty),
      rate: input.cost.toFixed(2),
      lineTotal: total.toFixed(2),
      mrp: product.mrp,
      sellingPrice: product.sellingPrice,
    });
    await tx
      .update(products)
      .set({
        stock: sql`${products.stock} + ${input.qty}`,
        costPrice: input.cost.toFixed(2),
        avgCost: input.cost.toFixed(4),
      })
      .where(and(eq(products.id, product.id), eq(products.gymId, gymId)));
  });
}

/* ------------------------------------------------------------------ */
/* Cash book (B11) + refund (B10)                                      */
/* ------------------------------------------------------------------ */

export type CashBookView = {
  date: string;
  opening: number;
  closing: number;
  difference: number;
  closed: boolean;
};

export async function getTodayCashBook(gymId: string): Promise<CashBookView> {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    const [book] = await tx
      .select()
      .from(cashBook)
      .where(and(eq(cashBook.gymId, gymId), eq(cashBook.date, today)))
      .limit(1);

    if (!book) {
      return { date: today, opening: 0, closing: 0, difference: 0, closed: false };
    }
    return {
      date: book.date,
      opening: Number(book.opening),
      closing: Number(book.closing),
      difference: Number(book.difference),
      closed: book.closedAt != null,
    };
  });
}

export async function closeCashBook(
  gymId: string,
  userId: string,
  countedCash: number
): Promise<CashBookView> {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    const [book] = await tx
      .select()
      .from(cashBook)
      .where(and(eq(cashBook.gymId, gymId), eq(cashBook.date, today)))
      .limit(1);

    const closing = book ? Number(book.closing) : 0;
    const difference = Math.round((countedCash - closing) * 100) / 100;

    if (book) {
      if (book.closedAt != null) throw new OpsError("Cash book is already closed for today");
      const updated = await tx
        .update(cashBook)
        .set({ closing: countedCash.toFixed(2), difference: difference.toFixed(2), closedBy: userId, closedAt: new Date() })
        .where(and(eq(cashBook.id, book.id), isNull(cashBook.closedAt)))
        .returning({ id: cashBook.id });
      if (!updated.length) throw new OpsError("Cash book is already closed for today");
    } else {
      await tx.insert(cashBook).values({
        gymId,
        date: today,
        opening: "0",
        closing: countedCash.toFixed(2),
        difference: countedCash.toFixed(2),
        closedBy: userId,
        closedAt: new Date(),
      });
    }

    return { date: today, opening: book ? Number(book.opening) : 0, closing: countedCash, difference, closed: true };
  });
}

export async function refundInvoice(
  gymId: string,
  staffUserId: string,
  invoiceId: string,
  amount: number,
  reason?: string
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.gymId, gymId)))
      .limit(1);
    if (!invoice) throw new OpsError("Invoice not found");

    const [paidRow] = await tx
      .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
      .from(payments)
      .where(
        and(
          eq(payments.invoiceId, invoiceId),
          inArray(payments.status, ["paid", "refunded"])
        )
      );
    const paid = Number(paidRow?.v ?? 0);
    if (amount > paid) throw new OpsError("Refund amount exceeds the paid amount");

    await tx.insert(creditNotes).values({
      paymentId: null,
      invoiceId,
      amount: amount.toFixed(2),
      reason: reason || null,
      createdBy: staffUserId,
    });

    await tx.insert(payments).values({
      invoiceId,
      memberId: invoice.memberId,
      amount: (-amount).toFixed(2),
      mode: "cash",
      status: "refunded",
      receivedBy: staffUserId,
    });

    const remaining = paid - amount;
    await tx
      .update(invoices)
      .set({ status: remaining <= 0 ? "void" : "partially_paid" })
      .where(eq(invoices.id, invoiceId));

    // A partial refund reopens the refunded slice as dues again so it stays
    // collectible and shows in dues lists/gate warnings.
    if (remaining > 0) {
      const [dueRow] = await tx
        .select({ id: dues.id })
        .from(dues)
        .where(eq(dues.invoiceId, invoiceId))
        .limit(1);
      if (dueRow) {
        await tx
          .update(dues)
          .set({ status: "pending", amount: amount.toFixed(2), dueDate: todayIST() })
          .where(eq(dues.id, dueRow.id));
      } else {
        await tx.insert(dues).values({
          invoiceId,
          dueDate: todayIST(),
          amount: amount.toFixed(2),
          status: "pending",
        });
      }
    }
  });
}

