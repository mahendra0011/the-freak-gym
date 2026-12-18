import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { withTenant } from "@/lib/db/client";
import {
  expenses,
  products,
  purchaseItems,
  purchases,
  saleItems,
  salePayments,
  saleReturnItems,
  saleReturns,
  sales,
  storeCustomers,
  suppliers,
  users,
} from "@/lib/db/schema";
import { addDays, todayIST } from "@/lib/os/membership";
import { round2, toNum } from "./core";
import { stockOverview } from "./products";
import { expiringBatches } from "./inventory";

async function rows<T = Record<string, unknown>>(tx: Db, query: SQL): Promise<T[]> {
  const res = await tx.execute(query);
  return res as unknown as T[];
}

function n(v: unknown): number {
  return toNum(v);
}

export function monthBounds(month?: string): { from: string; to: string; month: string } {
  const today = todayIST();
  const m = /^\d{4}-\d{2}$/.test(month ?? "") ? (month as string) : today.slice(0, 7);
  const [y, mo] = m.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { from: `${m}-01`, to: `${m}-${String(lastDay).padStart(2, "0")}`, month: m };
}

/* ------------------------------- dashboard ------------------------------- */

export type DashboardData = {
  today: string;
  todaySales: number;
  todayBills: number;
  todayProfit: number | null;
  rangeSales: number;
  rangeBills: number;
  rangeProfit: number | null;
  pendingDues: number;
  pendingDuesCount: number;
  supplierPayable: number;
  lowStockCount: number;
  outOfStockCount: number;
  expiry: { expired: number; d30: number; d60: number; d90: number };
  graph: { date: string; total: number; bills: number }[];
  topProducts: { productId: string; name: string; qty: number; revenue: number }[];
  paymentSplit: { mode: string; amount: number }[];
  recentSales: { id: string; invoiceNo: string; customerName: string | null; total: number; status: string; createdAt: string }[];
  pendingAdjustments: number;
};

export async function getStoreDashboard(gymId: string, rangeDays = 7, canProfit = false): Promise<DashboardData> {
  const range = rangeDays === 30 ? 30 : 7;
  const today = todayIST();
  const from = addDays(today, -(range - 1));
  return withTenant(gymId, async (tx) => {
    const profitQuery = (fromD: string, toD: string) =>
      rows<{ profit: string }>(
        tx,
        sql`select coalesce(sum(${saleItems.taxableValue} - ${saleItems.costPrice} * ${saleItems.qty}), 0) as profit
            from ${saleItems} join ${sales} on ${sales.id} = ${saleItems.saleId}
            where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
              and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${fromD} and ${toD}`
      );

    // Every widget read is independent — pipeline them in one wave instead of
    // ~14 sequential round-trips (~10s on a remote DB, now ~1.5s).
    const [
      [todayRow],
      [rangeRow],
      [todayProfitRow],
      [rangeProfitRow],
      [duesRow],
      [payRow],
      [stockRow],
      exp,
      graphRows,
      topRows,
      modeRows,
      recent,
      [adjRow],
    ] = await Promise.all([
      rows<{ total: string; bills: string }>(
        tx,
        sql`select coalesce(sum(${sales.total}), 0) as total, count(*) as bills from ${sales}
            where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
              and (${sales.createdAt} at time zone 'Asia/Kolkata')::date = ${today}`
      ),
      rows<{ total: string; bills: string }>(
        tx,
        sql`select coalesce(sum(${sales.total}), 0) as total, count(*) as bills from ${sales}
            where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
              and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${today}`
      ),
      canProfit ? profitQuery(today, today) : Promise.resolve([] as { profit: string }[]),
      canProfit ? profitQuery(from, today) : Promise.resolve([] as { profit: string }[]),
      rows<{ due: string; c: string }>(
        tx,
        sql`select coalesce(sum(${sales.due}), 0) as due, count(*) as c from ${sales}
            where ${sales.gymId} = ${gymId} and ${sales.status} in ('due','partial') and ${sales.due} > 0`
      ),
      rows<{ due: string; adv: string }>(
        tx,
        sql`select
              coalesce((select sum(${purchases.due}) from ${purchases} where ${purchases.gymId} = ${gymId} and ${purchases.deletedAt} is null and ${purchases.status}::text <> 'cancelled'), 0) as due,
              coalesce((select sum(sp.unallocated_amount) from supplier_payments sp where sp.gym_id = ${gymId} and sp.deleted_at is null), 0) as adv`
      ),
      rows<{ low: string; out: string }>(
        tx,
        sql`select
              count(*) filter (where ${products.stock} <= ${products.reorderLevel}) as low,
              count(*) filter (where ${products.stock} <= 0) as out
            from ${products} where ${products.gymId} = ${gymId} and ${products.deletedAt} is null and ${products.status} = 'active'`
      ),
      expiringBatches(gymId, 90),
      rows<{ d: string; total: string; bills: string }>(
        tx,
        sql`select to_char((${sales.createdAt} at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD') as d,
                   coalesce(sum(${sales.total}), 0) as total, count(*) as bills
            from ${sales}
            where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
              and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${today}
            group by 1 order by 1`
      ),
      rows<{ productId: string; name: string; qty: string; revenue: string }>(
        tx,
        sql`select ${saleItems.productId} as "productId", coalesce(${saleItems.productName}, ${products.name}) as name,
                   sum(${saleItems.qty}) as qty, sum(${saleItems.lineTotal}) as revenue
            from ${saleItems} join ${sales} on ${sales.id} = ${saleItems.saleId}
            left join ${products} on ${products.id} = ${saleItems.productId}
            where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
              and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${today}
            group by 1, 2 order by qty desc limit 5`
      ),
      rows<{ mode: string; amount: string }>(
        tx,
        sql`select ${salePayments.mode}::text as mode, coalesce(sum(${salePayments.amount}), 0) as amount
            from ${salePayments}
            where ${salePayments.gymId} = ${gymId} and ${salePayments.reversedAt} is null
              and (${salePayments.paidAt} at time zone 'Asia/Kolkata')::date between ${from} and ${today}
            group by 1 order by 2 desc`
      ),
      rows<{ id: string; invoiceNo: string; customerName: string | null; total: string; status: string; createdAt: string }>(
        tx,
        sql`select ${sales.id} as id, ${sales.invoiceNo} as "invoiceNo", ${storeCustomers.name} as "customerName",
                   ${sales.total} as total, ${sales.status}::text as status, ${sales.createdAt}::text as "createdAt"
            from ${sales} left join ${storeCustomers} on ${storeCustomers.id} = ${sales.customerId}
            where ${sales.gymId} = ${gymId} order by ${sales.createdAt} desc limit 10`
      ),
      rows<{ c: string }>(
        tx,
        sql`select count(*) as c from stock_adjustments where gym_id = ${gymId} and status = 'pending' and deleted_at is null`
      ),
    ]);

    const expiry = {
      expired: exp.filter((e) => e.expired).length,
      d30: exp.filter((e) => !e.expired && e.daysLeft <= 30).length,
      d60: exp.filter((e) => !e.expired && e.daysLeft > 30 && e.daysLeft <= 60).length,
      d90: exp.filter((e) => !e.expired && e.daysLeft > 60 && e.daysLeft <= 90).length,
    };
    const graphMap = new Map(graphRows.map((r) => [r.d, r]));
    const graph: DashboardData["graph"] = [];
    for (let i = range - 1; i >= 0; i--) {
      const d = addDays(today, -i);
      const g = graphMap.get(d);
      graph.push({ date: d, total: n(g?.total), bills: Number(g?.bills ?? 0) });
    }
    return {
      today,
      todaySales: n(todayRow?.total),
      todayBills: Number(todayRow?.bills ?? 0),
      todayProfit: canProfit ? round2(n(todayProfitRow?.profit)) : null,
      rangeSales: n(rangeRow?.total),
      rangeBills: Number(rangeRow?.bills ?? 0),
      rangeProfit: canProfit ? round2(n(rangeProfitRow?.profit)) : null,
      pendingDues: n(duesRow?.due),
      pendingDuesCount: Number(duesRow?.c ?? 0),
      supplierPayable: round2(n(payRow?.due) - n(payRow?.adv)),
      lowStockCount: Number(stockRow?.low ?? 0),
      outOfStockCount: Number(stockRow?.out ?? 0),
      expiry,
      graph,
      topProducts: topRows.map((r) => ({ productId: r.productId, name: r.name, qty: n(r.qty), revenue: n(r.revenue) })),
      paymentSplit: modeRows.map((r) => ({ mode: r.mode, amount: n(r.amount) })),
      recentSales: recent.map((r) => ({ ...r, total: n(r.total) })),
      pendingAdjustments: Number(adjRow?.c ?? 0),
    };
  });
}

/* ----------------------------- sales reports ----------------------------- */

export type SalesReport = {
  from: string;
  to: string;
  bills: number;
  gross: number;
  discount: number;
  taxable: number;
  tax: number;
  net: number;
  paid: number;
  due: number;
  cancelledBills: number;
  cancelledValue: number;
  byDay: { date: string; bills: number; net: number; tax: number; discount: number }[];
  byMode: { mode: string; amount: number }[];
  byStaff: { staffId: string; name: string; bills: number; net: number; discount: number; commission: number }[];
};

export async function getSalesReport(gymId: string, from: string, to: string): Promise<SalesReport> {
  return withTenant(gymId, async (tx) => {
    const dateCond = sql`(${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}`;
    const [sum] = await rows<Record<string, string>>(
      tx,
      sql`select
            count(*) filter (where ${sales.status}::text <> 'cancelled') as bills,
            coalesce(sum(${sales.subtotal}) filter (where ${sales.status}::text <> 'cancelled'), 0) as gross,
            coalesce(sum(${sales.discount}) filter (where ${sales.status}::text <> 'cancelled'), 0) as discount,
            coalesce(sum(${sales.taxableValue}) filter (where ${sales.status}::text <> 'cancelled'), 0) as taxable,
            coalesce(sum(${sales.tax}) filter (where ${sales.status}::text <> 'cancelled'), 0) as tax,
            coalesce(sum(${sales.total}) filter (where ${sales.status}::text <> 'cancelled'), 0) as net,
            coalesce(sum(${sales.paid}) filter (where ${sales.status}::text <> 'cancelled'), 0) as paid,
            coalesce(sum(${sales.due}) filter (where ${sales.status}::text <> 'cancelled'), 0) as due,
            count(*) filter (where ${sales.status}::text = 'cancelled') as cancelled_bills,
            coalesce(sum(${sales.total}) filter (where ${sales.status}::text = 'cancelled'), 0) as cancelled_value
          from ${sales} where ${sales.gymId} = ${gymId} and ${dateCond}`
    );
    const dayRows = await rows<Record<string, string>>(
      tx,
      sql`select to_char((${sales.createdAt} at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD') as date,
                 count(*) as bills, coalesce(sum(${sales.total}), 0) as net, coalesce(sum(${sales.tax}), 0) as tax,
                 coalesce(sum(${sales.discount}), 0) as discount
          from ${sales} where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled' and ${dateCond}
          group by 1 order by 1`
    );
    const modeRows = await rows<Record<string, string>>(
      tx,
      sql`select ${salePayments.mode}::text as mode, coalesce(sum(${salePayments.amount}), 0) as amount
          from ${salePayments}
          where ${salePayments.gymId} = ${gymId} and ${salePayments.reversedAt} is null
            and (${salePayments.paidAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}
          group by 1 order by 2 desc`
    );
    const staffRows = await rows<Record<string, string>>(
      tx,
      sql`select coalesce(${sales.createdBy}::text, '') as staff_id, coalesce(${users.name}, 'System') as name,
                 count(*) as bills, coalesce(sum(${sales.total}), 0) as net, coalesce(sum(${sales.discount}), 0) as discount,
                 coalesce((select sum(${saleItems.commissionAmount}) from ${saleItems} join ${sales} s2 on s2.id = ${saleItems.saleId}
                           where s2.created_by = ${sales.createdBy} and s2.gym_id = ${gymId} and s2.status::text <> 'cancelled'
                             and (s2.created_at at time zone 'Asia/Kolkata')::date between ${from} and ${to}), 0) as commission
          from ${sales} left join ${users} on ${users.id} = ${sales.createdBy}
          where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled' and ${dateCond}
          group by 1, 2 order by net desc`
    );
    return {
      from,
      to,
      bills: Number(sum?.bills ?? 0),
      gross: n(sum?.gross),
      discount: n(sum?.discount),
      taxable: n(sum?.taxable),
      tax: n(sum?.tax),
      net: n(sum?.net),
      paid: n(sum?.paid),
      due: n(sum?.due),
      cancelledBills: Number(sum?.cancelled_bills ?? 0),
      cancelledValue: n(sum?.cancelled_value),
      byDay: dayRows.map((r) => ({ date: r.date, bills: Number(r.bills), net: n(r.net), tax: n(r.tax), discount: n(r.discount) })),
      byMode: modeRows.map((r) => ({ mode: r.mode, amount: n(r.amount) })),
      byStaff: staffRows.map((r) => ({
        staffId: r.staff_id,
        name: r.name,
        bills: Number(r.bills),
        net: n(r.net),
        discount: n(r.discount),
        commission: n(r.commission),
      })),
    };
  });
}

/* ------------------------------ product report ------------------------------ */

export type ProductReportRow = {
  productId: string;
  name: string;
  sku: string | null;
  qty: number;
  revenue: number;
  taxable: number;
  cogs: number | null;
  profit: number | null;
  returnsQty: number;
};

export async function getProductReport(gymId: string, from: string, to: string, canProfit = false): Promise<ProductReportRow[]> {
  return withTenant(gymId, async (tx) => {
    const res = await rows<Record<string, string>>(
      tx,
      sql`select ${saleItems.productId} as "productId",
                 coalesce(${saleItems.productName}, ${products.name}, 'Unknown') as name,
                 ${products.sku} as sku,
                 coalesce(sum(${saleItems.qty}), 0) as qty,
                 coalesce(sum(${saleItems.lineTotal}), 0) as revenue,
                 coalesce(sum(${saleItems.taxableValue}), 0) as taxable,
                 coalesce(sum(${saleItems.costPrice} * ${saleItems.qty}), 0) as cogs,
                 coalesce(sum(${saleItems.returnedQty}), 0) as returned
          from ${saleItems} join ${sales} on ${sales.id} = ${saleItems.saleId}
          left join ${products} on ${products.id} = ${saleItems.productId}
          where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
            and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}
          group by 1, 2, 3 order by qty desc`
    );
    return res.map((r) => {
      const taxable = n(r.taxable);
      const cogs = n(r.cogs);
      return {
        productId: r.productId,
        name: r.name,
        sku: r.sku ?? null,
        qty: n(r.qty),
        revenue: n(r.revenue),
        taxable,
        cogs: canProfit ? cogs : null,
        profit: canProfit ? round2(taxable - cogs) : null,
        returnsQty: n(r.returned),
      };
    });
  });
}

/* --------------------------------- GST --------------------------------- */

export type GstReport = {
  month: string;
  from: string;
  to: string;
  b2c: { gstPercent: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }[];
  hsn: { hsnCode: string; gstPercent: number; taxable: number; cgst: number; sgst: number; igst: number; qty: number }[];
  totals: { taxable: number; cgst: number; sgst: number; igst: number; total: number };
  purchases: { gstPercent: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }[];
  purchaseTotals: { taxable: number; cgst: number; sgst: number; igst: number; total: number };
};

export async function getGstReport(gymId: string, month?: string): Promise<GstReport> {
  const { from, to, month: m } = monthBounds(month);
  return withTenant(gymId, async (tx) => {
    const b2cRows = await rows<Record<string, string>>(
      tx,
      sql`select ${saleItems.gstPercent} as gst, coalesce(sum(${saleItems.taxableValue}), 0) as taxable,
                 coalesce(sum(${saleItems.cgst}), 0) as cgst, coalesce(sum(${saleItems.sgst}), 0) as sgst,
                 coalesce(sum(${saleItems.igst}), 0) as igst, coalesce(sum(${saleItems.lineTotal}), 0) as total
          from ${saleItems} join ${sales} on ${sales.id} = ${saleItems.saleId}
          where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
            and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}
          group by 1 order by 1`
    );
    const hsnRows = await rows<Record<string, string>>(
      tx,
      sql`select coalesce(nullif(${saleItems.hsnCode}, ''), '—') as hsn, ${saleItems.gstPercent} as gst,
                 coalesce(sum(${saleItems.taxableValue}), 0) as taxable, coalesce(sum(${saleItems.cgst}), 0) as cgst,
                 coalesce(sum(${saleItems.sgst}), 0) as sgst, coalesce(sum(${saleItems.igst}), 0) as igst,
                 coalesce(sum(${saleItems.qty}), 0) as qty
          from ${saleItems} join ${sales} on ${sales.id} = ${saleItems.saleId}
          where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
            and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}
          group by 1, 2 order by 1, 2`
    );
    const purchRows = await rows<Record<string, string>>(
      tx,
      sql`select ${purchaseItems.gstPercent} as gst, coalesce(sum(${purchaseItems.taxableValue}), 0) as taxable,
                 coalesce(sum(${purchaseItems.cgst}), 0) as cgst, coalesce(sum(${purchaseItems.sgst}), 0) as sgst,
                 coalesce(sum(${purchaseItems.igst}), 0) as igst, coalesce(sum(${purchaseItems.lineTotal}), 0) as total
          from ${purchaseItems} join ${purchases} on ${purchases.id} = ${purchaseItems.purchaseId}
          where ${purchases.gymId} = ${gymId} and ${purchases.deletedAt} is null and ${purchases.status}::text <> 'cancelled'
            and ${purchases.purchaseDate} between ${from} and ${to}
          group by 1 order by 1`
    );
    const b2c = b2cRows.map((r) => ({ gstPercent: n(r.gst), taxable: n(r.taxable), cgst: n(r.cgst), sgst: n(r.sgst), igst: n(r.igst), total: n(r.total) }));
    const purchaseRows = purchRows.map((r) => ({ gstPercent: n(r.gst), taxable: n(r.taxable), cgst: n(r.cgst), sgst: n(r.sgst), igst: n(r.igst), total: n(r.total) }));
    return {
      month: m,
      from,
      to,
      b2c,
      hsn: hsnRows.map((r) => ({
        hsnCode: r.hsn,
        gstPercent: n(r.gst),
        taxable: n(r.taxable),
        cgst: n(r.cgst),
        sgst: n(r.sgst),
        igst: n(r.igst),
        qty: n(r.qty),
      })),
      totals: {
        taxable: round2(b2c.reduce((s, r) => s + r.taxable, 0)),
        cgst: round2(b2c.reduce((s, r) => s + r.cgst, 0)),
        sgst: round2(b2c.reduce((s, r) => s + r.sgst, 0)),
        igst: round2(b2c.reduce((s, r) => s + r.igst, 0)),
        total: round2(b2c.reduce((s, r) => s + r.total, 0)),
      },
      purchases: purchaseRows,
      purchaseTotals: {
        taxable: round2(purchaseRows.reduce((s, r) => s + r.taxable, 0)),
        cgst: round2(purchaseRows.reduce((s, r) => s + r.cgst, 0)),
        sgst: round2(purchaseRows.reduce((s, r) => s + r.sgst, 0)),
        igst: round2(purchaseRows.reduce((s, r) => s + r.igst, 0)),
        total: round2(purchaseRows.reduce((s, r) => s + r.total, 0)),
      },
    };
  });
}

/* ---------------------------- dues & payables ---------------------------- */

export type DueRow = {
  customerId: string;
  name: string;
  phone: string | null;
  creditLimit: number;
  due: number;
  bills: number;
  oldestDueDate: string | null;
  current: number;
  d1_30: number;
  d31_60: number;
  d60plus: number;
};

export async function getDuesReport(gymId: string): Promise<DueRow[]> {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    const res = await rows<Record<string, string>>(
      tx,
      sql`select ${storeCustomers.id} as id, coalesce(${storeCustomers.name}, 'Member') as name, ${storeCustomers.phone} as phone,
                 ${storeCustomers.creditLimit} as "creditLimit", coalesce(sum(${sales.due}), 0) as due, count(*) as bills,
                 min(coalesce(${sales.dueDate}, (${sales.createdAt} at time zone 'Asia/Kolkata')::date))::text as oldest,
                 coalesce(sum(${sales.due}) filter (where coalesce(${sales.dueDate}, (${sales.createdAt} at time zone 'Asia/Kolkata')::date) >= ${today}), 0) as current,
                 coalesce(sum(${sales.due}) filter (where ${today} - coalesce(${sales.dueDate}, (${sales.createdAt} at time zone 'Asia/Kolkata')::date) between 1 and 30), 0) as d1_30,
                 coalesce(sum(${sales.due}) filter (where ${today} - coalesce(${sales.dueDate}, (${sales.createdAt} at time zone 'Asia/Kolkata')::date) between 31 and 60), 0) as d31_60,
                 coalesce(sum(${sales.due}) filter (where ${today} - coalesce(${sales.dueDate}, (${sales.createdAt} at time zone 'Asia/Kolkata')::date) > 60), 0) as d60plus
          from ${sales} join ${storeCustomers} on ${storeCustomers.id} = ${sales.customerId}
          where ${sales.gymId} = ${gymId} and ${sales.status} in ('due','partial') and ${sales.due} > 0
          group by 1, 2, 3, 4 order by due desc`
    );
    return res.map((r) => ({
      customerId: r.id,
      name: r.name,
      phone: r.phone ?? null,
      creditLimit: n(r.creditLimit),
      due: n(r.due),
      bills: Number(r.bills),
      oldestDueDate: r.oldest ?? null,
      current: n(r.current),
      d1_30: n(r.d1_30),
      d31_60: n(r.d31_60),
      d60plus: n(r.d60plus),
    }));
  });
}

export type PayableRow = {
  supplierId: string;
  name: string;
  phone: string | null;
  due: number;
  advance: number;
  outstanding: number;
  bills: number;
  oldestDate: string | null;
};

export async function getPayablesReport(gymId: string): Promise<PayableRow[]> {
  return withTenant(gymId, async (tx) => {
    const res = await rows<Record<string, string>>(
      tx,
      sql`select ${suppliers.id} as id, ${suppliers.name} as name, ${suppliers.phone} as phone,
                 coalesce((select sum(${purchases.due}) from ${purchases} where ${purchases.supplierId} = ${suppliers.id} and ${purchases.gymId} = ${gymId} and ${purchases.deletedAt} is null and ${purchases.status}::text <> 'cancelled'), 0) as due,
                 coalesce((select sum(sp.unallocated_amount) from supplier_payments sp where sp.supplier_id = ${suppliers.id} and sp.gym_id = ${gymId} and sp.deleted_at is null), 0) as advance,
                 (select count(*) from ${purchases} where ${purchases.supplierId} = ${suppliers.id} and ${purchases.gymId} = ${gymId} and ${purchases.due} > 0 and ${purchases.status}::text <> 'cancelled') as bills,
                 (select min(${purchases.purchaseDate})::text from ${purchases} where ${purchases.supplierId} = ${suppliers.id} and ${purchases.gymId} = ${gymId} and ${purchases.due} > 0 and ${purchases.status}::text <> 'cancelled') as oldest
          from ${suppliers}
          where ${suppliers.gymId} = ${gymId} and ${suppliers.deletedAt} is null
          order by due desc`
    );
    return res
      .map((r) => ({
        supplierId: r.id,
        name: r.name,
        phone: r.phone ?? null,
        due: n(r.due),
        advance: n(r.advance),
        outstanding: round2(n(r.due) - n(r.advance)),
        bills: Number(r.bills ?? 0),
        oldestDate: r.oldest ?? null,
      }))
      .filter((r) => r.due > 0 || r.advance > 0);
  });
}

/* --------------------------- returns / discounts --------------------------- */

export async function getReturnsReport(gymId: string, from: string, to: string) {
  return withTenant(gymId, async (tx) => {
    const res = await rows<Record<string, string>>(
      tx,
      sql`select ${saleReturns.refundMode}::text as mode, count(*) as returns,
                 coalesce(sum(${saleReturns.total}), 0) as total, coalesce(sum(${saleReturns.refundAmount}), 0) as refunded,
                 coalesce(sum(${saleReturns.restoreDue}), 0) as restored
          from ${saleReturns}
          where ${saleReturns.gymId} = ${gymId} and ${saleReturns.status} = 'completed'
            and (${saleReturns.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}
          group by 1 order by 2 desc`
    );
    return res.map((r) => ({
      mode: r.mode,
      returns: Number(r.returns),
      total: n(r.total),
      refunded: n(r.refunded),
      restored: n(r.restored),
    }));
  });
}

export async function getDiscountReport(gymId: string, from: string, to: string) {
  return withTenant(gymId, async (tx) => {
    const res = await rows<Record<string, string>>(
      tx,
      sql`select coalesce(${sales.createdBy}::text, '') as staff_id, coalesce(${users.name}, 'System') as name,
                 count(*) as bills, coalesce(sum(${sales.discount}), 0) as discount,
                 coalesce(sum(${sales.total}), 0) as net,
                 count(*) filter (where ${sales.discountApprovedBy} is not null) as approvals
          from ${sales} left join ${users} on ${users.id} = ${sales.createdBy}
          where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
            and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}
          group by 1, 2 order by discount desc`
    );
    return res.map((r) => ({
      staffId: r.staff_id,
      name: r.name,
      bills: Number(r.bills),
      discount: n(r.discount),
      net: n(r.net),
      approvals: Number(r.approvals ?? 0),
      discountPct: n(r.net) + n(r.discount) > 0 ? round2((n(r.discount) / (n(r.net) + n(r.discount))) * 100) : 0,
    }));
  });
}

/* ---------------------------------- P&L ---------------------------------- */

export type PnlReport = {
  from: string;
  to: string;
  grossSales: number;
  returns: number;
  netSales: number;
  taxCollected: number;
  cogs: number;
  grossProfit: number;
  expenses: number;
  expenseByCategory: { category: string; amount: number }[];
  netProfit: number;
};

export async function getPnl(gymId: string, from: string, to: string): Promise<PnlReport> {
  return withTenant(gymId, async (tx) => {
    const [s] = await rows<Record<string, string>>(
      tx,
      sql`select
            coalesce(sum(${saleItems.taxableValue}), 0) as net_sales,
            coalesce(sum(${saleItems.costPrice} * ${saleItems.qty}), 0) as cogs,
            coalesce((select sum(${sales.tax}) from ${sales}
                      where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
                        and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}), 0) as sales_tax
          from ${saleItems} join ${sales} on ${sales.id} = ${saleItems.saleId}
          where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
            and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}`
    );
    const [r] = await rows<Record<string, string>>(
      tx,
      sql`select coalesce(sum(${saleReturns.subtotal}), 0) as returns_taxable, coalesce(sum(${saleReturns.tax}), 0) as returns_tax
          from ${saleReturns}
          where ${saleReturns.gymId} = ${gymId} and ${saleReturns.status} = 'completed'
            and (${saleReturns.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}`
    );
    const [rCogs] = await rows<Record<string, string>>(
      tx,
      sql`select coalesce(sum(${saleReturnItems.restockQty} * ${saleItems.costPrice}), 0) as cogs_restored
          from ${saleReturnItems}
          join ${saleReturns} on ${saleReturns.id} = ${saleReturnItems.returnId}
          join ${saleItems} on ${saleItems.id} = ${saleReturnItems.saleItemId}
          where ${saleReturns.gymId} = ${gymId} and ${saleReturns.status} = 'completed'
            and (${saleReturns.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}`
    );
    const expRows = await rows<Record<string, string>>(
      tx,
      sql`select ${expenses.category} as category, coalesce(sum(${expenses.amount}), 0) as amount
          from ${expenses}
          where ${expenses.gymId} = ${gymId} and ${expenses.scope} = 'store' and ${expenses.deletedAt} is null
            and ${expenses.date} between ${from} and ${to}
          group by 1 order by 2 desc`
    );
    const grossSales = n(s?.net_sales);
    const returns = n(r?.returns_taxable);
    const netSales = round2(grossSales - returns);
    const cogs = round2(n(s?.cogs) - n(rCogs?.cogs_restored));
    const grossProfit = round2(netSales - cogs);
    const expenseByCategory = expRows.map((e) => ({ category: e.category, amount: n(e.amount) }));
    const expensesTotal = round2(expenseByCategory.reduce((a, b) => a + b.amount, 0));
    return {
      from,
      to,
      grossSales,
      returns,
      netSales,
      taxCollected: round2(n(s?.sales_tax) - n(r?.returns_tax)),
      cogs,
      grossProfit,
      expenses: expensesTotal,
      expenseByCategory,
      netProfit: round2(grossProfit - expensesTotal),
    };
  });
}

/* ------------------------------ other reports ------------------------------ */

export async function getStaffReport(gymId: string, from: string, to: string) {
  return withTenant(gymId, async (tx) => {
    const res = await rows<Record<string, string>>(
      tx,
      sql`select coalesce(${sales.createdBy}::text, '') as staff_id, coalesce(${users.name}, 'System') as name,
                 count(*) as bills, coalesce(sum(${sales.total}), 0) as sales,
                 coalesce(sum(${sales.discount}), 0) as discount,
                 coalesce((select sum(${saleItems.commissionAmount}) from ${saleItems} join ${sales} s2 on s2.id = ${saleItems.saleId}
                           where s2.created_by = ${sales.createdBy} and s2.gym_id = ${gymId} and s2.status::text <> 'cancelled'
                             and (s2.created_at at time zone 'Asia/Kolkata')::date between ${from} and ${to}), 0) as commission
          from ${sales} left join ${users} on ${users.id} = ${sales.createdBy}
          where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
            and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}
          group by 1, 2 order by sales desc`
    );
    return res.map((r) => ({
      staffId: r.staff_id,
      name: r.name,
      bills: Number(r.bills),
      sales: n(r.sales),
      discount: n(r.discount),
      commission: n(r.commission),
    }));
  });
}

export type LowStockRow = {
  productId: string;
  name: string;
  sku: string | null;
  stock: number;
  reorderLevel: number;
  shortage: number;
  categoryName: string | null;
};

export async function getLowStock(gymId: string): Promise<LowStockRow[]> {
  return withTenant(gymId, async (tx) => {
    const res = await rows<Record<string, string>>(
      tx,
      sql`select ${products.id} as id, ${products.name} as name, ${products.sku} as sku,
                 ${products.stock} as stock, ${products.reorderLevel} as reorder,
                 greatest(${products.reorderLevel} - ${products.stock}, 0) as shortage
          from ${products}
          where ${products.gymId} = ${gymId} and ${products.deletedAt} is null and ${products.status} = 'active'
            and ${products.stock} <= ${products.reorderLevel}
          order by (${products.stock} <= 0) desc, ${products.name}`
    );
    return res.map((r) => ({
      productId: r.id,
      name: r.name,
      sku: r.sku ?? null,
      stock: n(r.stock),
      reorderLevel: n(r.reorder),
      shortage: n(r.shortage),
      categoryName: null,
    }));
  });
}

export async function getStockValuation(gymId: string, canCost: boolean) {
  const rows = await stockOverview(gymId, { includeCost: canCost });
  return {
    items: rows,
    totalCostValue: canCost ? round2(rows.reduce((s, r) => s + (r.stockValueCost ?? 0), 0)) : null,
    totalSellingValue: round2(rows.reduce((s, r) => s + r.stockValueSelling, 0)),
  };
}

export async function getDeadStock(gymId: string, days = 60) {
  const today = todayIST();
  const since = addDays(today, -days);
  return withTenant(gymId, async (tx) => {
    const res = await rows<Record<string, string>>(
      tx,
      sql`select ${products.id} as id, ${products.name} as name, ${products.stock} as stock,
                 ${products.avgCost} as cost, ${products.mrp} as mrp
          from ${products}
          where ${products.gymId} = ${gymId} and ${products.deletedAt} is null and ${products.stock} > 0
            and not exists (
              select 1 from ${saleItems} join ${sales} on ${sales.id} = ${saleItems.saleId}
              where ${saleItems.productId} = ${products.id} and ${sales.status}::text <> 'cancelled'
                and (${sales.createdAt} at time zone 'Asia/Kolkata')::date >= ${since}
            )
          order by ${products.stock} desc`
    );
    return res.map((r) => ({
      productId: r.id,
      name: r.name,
      stock: n(r.stock),
      cost: n(r.cost),
      valueBlocked: round2(n(r.stock) * n(r.cost)),
    }));
  });
}

void isNull;
void and;
void eq;
void salePayments;
