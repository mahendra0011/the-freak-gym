import { NextResponse } from "next/server";
import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { saleItems, sales, storeCustomers } from "@/lib/db/schema";
import { getMemberIdByUserId } from "@/lib/os/members";
import { toNum } from "@/lib/os/store/core";
import { round2 } from "@/lib/os/store/core";

/**
 * GET /api/v1/member/store/purchases?limit=
 * Member's own store invoices (via linked store customer) with items + dues summary.
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ code: "UNAUTHORIZED", message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }
  const limit = Math.min(100, Math.max(1, Number(new URL(req.url).searchParams.get("limit") ?? 50) || 50));
  const gymId = user.gymId;
  try {
    const memberId = await getMemberIdByUserId(gymId, user.id);
    if (!memberId) return NextResponse.json({ items: [], summary: { bills: 0, total: 0, paid: 0, due: 0 } });
    const data = await withTenant(gymId, async (tx) => {
      const [customer] = await tx
        .select({ id: storeCustomers.id, name: storeCustomers.name, phone: storeCustomers.phone, creditLimit: storeCustomers.creditLimit })
        .from(storeCustomers)
        .where(and(eq(storeCustomers.gymId, gymId), eq(storeCustomers.memberId, memberId), isNull(storeCustomers.deletedAt)))
        .limit(1);
      if (!customer) return { customer: null, items: [], summary: { bills: 0, total: 0, paid: 0, due: 0 } };
      const bills = await tx
        .select({
          id: sales.id,
          invoiceNo: sales.invoiceNo,
          status: sales.status,
          total: sales.total,
          paid: sales.paid,
          due: sales.due,
          dueDate: sales.dueDate,
          createdAt: sales.createdAt,
        })
        .from(sales)
        .where(and(eq(sales.gymId, gymId), eq(sales.customerId, customer.id), ne(sales.status, "cancelled")))
        .orderBy(desc(sales.createdAt))
        .limit(limit);
      const ids = bills.map((b) => b.id);
      const itemsBySale = new Map<string, { productName: string; qty: number; price: number; lineTotal: number }[]>();
      if (ids.length) {
        const lines = await tx
          .select({
            saleId: saleItems.saleId,
            productName: saleItems.productName,
            qty: saleItems.qty,
            price: saleItems.price,
            lineTotal: saleItems.lineTotal,
          })
          .from(saleItems)
          .where(inArray(saleItems.saleId, ids));
        for (const l of lines) {
          const arr = itemsBySale.get(l.saleId) ?? [];
          arr.push({ productName: l.productName ?? "Item", qty: toNum(l.qty), price: toNum(l.price), lineTotal: toNum(l.lineTotal) });
          itemsBySale.set(l.saleId, arr);
        }
      }
      const items = bills.map((b) => ({
        id: b.id,
        invoiceNo: b.invoiceNo,
        total: toNum(b.total),
        paid: toNum(b.paid),
        due: toNum(b.due),
        dueDate: b.dueDate,
        createdAt: b.createdAt instanceof Date ? b.createdAt.toISOString() : String(b.createdAt),
        lines: itemsBySale.get(b.id) ?? [],
      }));
      const summary = {
        bills: items.length,
        total: round2(items.reduce((s, i) => s + i.total, 0)),
        paid: round2(items.reduce((s, i) => s + i.paid, 0)),
        due: round2(items.reduce((s, i) => s + i.due, 0)),
      };
      return {
        customer: { id: customer.id, name: customer.name, phone: customer.phone, creditLimit: toNum(customer.creditLimit) },
        items,
        summary,
      };
    });
    return NextResponse.json(data);
  } catch (e) {
    console.error("[member/store/purchases]", e);
    return NextResponse.json({ code: "ERROR", message: "Purchases failed to load" }, { status: 500 });
  }
}
