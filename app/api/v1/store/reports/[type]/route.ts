import { and, eq, sql } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { saleItems, sales, storeCreditNotes, products } from "@/lib/db/schema";
import { canDo, okJson, storeApiError, storeApiGuard, stripCost } from "@/lib/os/store/api";
import { toNum } from "@/lib/os/store/core";
import { expiringBatches } from "@/lib/os/store/inventory";
import { listCreditNotes, listSaleReturns } from "@/lib/os/store/pos";
import {
  getDeadStock,
  getDiscountReport,
  getDuesReport,
  getGstReport,
  getLowStock,
  getPayablesReport,
  getPnl,
  getProductReport,
  getReturnsReport,
  getSalesReport,
  getStaffReport,
  getStockValuation,
  monthBounds,
} from "@/lib/os/store/reports";
import { todayIST } from "@/lib/os/membership";

function isDate(s: string | null): s is string {
  return Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));
}

/**
 * GET /api/v1/store/reports/[type]?from=&to=&month=&days=&categoryId=&brandId=&sort=&staffId=&status=
 * type: sales-daily | sales-summary | products | staff | commissions | category-brand |
 *       pnl | stock | low-stock | expiry | dead-stock | gst | dues | payables | returns |
 *       discounts | credit-notes | reorder-suggestions
 */
export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const ctx = await storeApiGuard("store.reports");
  if ("response" in ctx) return ctx.response;
  const { type: rawType } = await params;
  const type = rawType.toLowerCase();
  const gymId = ctx.gymId;
  const sp = new URL(req.url).searchParams;
  const today = todayIST();
  const mb = monthBounds(sp.get("month") ?? undefined);
  const from = isDate(sp.get("from")) ? (sp.get("from") as string) : mb.from;
  const to = isDate(sp.get("to")) ? (sp.get("to") as string) : today;
  const canProfit = canDo(ctx, "store.profit.view");
  const canCost = canDo(ctx, "store.cost.view");

  try {
    switch (type) {
      case "sales-daily":
      case "sales-summary": {
        const date = isDate(sp.get("date")) ? (sp.get("date") as string) : today;
        const f = type === "sales-daily" ? date : from;
        const t = type === "sales-daily" ? date : to;
        const report = await getSalesReport(gymId, f, t);
        if (type === "sales-summary") {
          const groupBy = sp.get("groupBy") === "month" ? "month" : sp.get("groupBy") === "week" ? "week" : "day";
          const series = await withTenant(gymId, async (tx) => {
            const fmt = groupBy === "month" ? "YYYY-MM" : groupBy === "week" ? 'IYYY-"W"IW' : "YYYY-MM-DD";
            const res = await tx.execute(sql`
              select to_char((${sales.createdAt} at time zone 'Asia/Kolkata')::date, ${fmt}) as bucket,
                     count(*) as bills, coalesce(sum(${sales.subtotal}), 0) as gross,
                     coalesce(sum(${sales.discount}), 0) as discount, coalesce(sum(${sales.tax}), 0) as tax,
                     coalesce(sum(${sales.total}), 0) as net
              from ${sales}
              where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
                and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${f} and ${t}
              group by 1 order by 1
            `);
            const list = (res as unknown as { rows?: Record<string, string>[] }).rows ?? (res as unknown as Record<string, string>[]);
            return (Array.isArray(list) ? list : []).map((r) => ({
              bucket: r.bucket,
              bills: Number(r.bills),
              gross: toNum(r.gross),
              discount: toNum(r.discount),
              tax: toNum(r.tax),
              net: toNum(r.net),
            }));
          });
          return okJson({ from: f, to: t, groupBy, series, summary: report });
        }
        return okJson(report);
      }
      case "products": {
        let rows = await getProductReport(gymId, from, to, canProfit);
        if (sp.get("categoryId") || sp.get("brandId")) {
          const prod = await withTenant(gymId, async (tx) =>
            tx
              .select({ id: products.id, categoryId: products.categoryId, brandId: products.brandId })
              .from(products)
              .where(and(eq(products.gymId, gymId)))
          );
          const catId = sp.get("categoryId");
          const brandId = sp.get("brandId");
          const allowed = new Set(
            prod.filter((p) => (!catId || p.categoryId === catId) && (!brandId || p.brandId === brandId)).map((p) => p.id)
          );
          rows = rows.filter((r) => allowed.has(r.productId));
        }
        const sort = sp.get("sort");
        if (sort === "qty") rows.sort((a, b) => b.qty - a.qty);
        else if (sort === "revenue") rows.sort((a, b) => b.revenue - a.revenue);
        else if (sort === "profit" && canProfit) rows.sort((a, b) => (b.profit ?? 0) - (a.profit ?? 0));
        return okJson({ from, to, items: rows, total: rows.length });
      }
      case "staff":
      case "commissions": {
        let rows = await getStaffReport(gymId, from, to);
        const staffId = sp.get("staffId");
        if (staffId) rows = rows.filter((r) => r.staffId === staffId);
        return okJson({ from, to, items: rows, total: rows.length, totalCommission: rows.reduce((s, r) => s + r.commission, 0) });
      }
      case "category-brand": {
        return okJson(
          await withTenant(gymId, async (tx) => {
            const data = await tx.execute(sql`
              select coalesce(c.name, 'Uncategorized') as category, coalesce(b.name, 'No brand') as brand,
                     coalesce(sum(${saleItems.qty}), 0) as qty,
                     coalesce(sum(${saleItems.lineTotal}), 0) as revenue,
                     coalesce(sum(${saleItems.taxableValue}), 0) as taxable,
                     coalesce(sum(${saleItems.costPrice} * ${saleItems.qty}), 0) as cogs
              from ${saleItems}
              join ${sales} on ${sales.id} = ${saleItems.saleId}
              left join ${products} p on p.id = ${saleItems.productId}
              left join store_categories c on c.id = p.category_id
              left join store_brands b on b.id = p.brand_id
              where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
                and (${sales.createdAt} at time zone 'Asia/Kolkata')::date between ${from} and ${to}
              group by 1, 2 order by revenue desc
            `);
            const list = (data as unknown as { rows?: Record<string, string>[] }).rows ?? (data as unknown as Record<string, string>[]);
            const items = (Array.isArray(list) ? list : []).map((r) => {
              const taxable = toNum(r.taxable);
              const cogs = toNum(r.cogs);
              return {
                category: r.category,
                brand: r.brand,
                qty: toNum(r.qty),
                revenue: toNum(r.revenue),
                taxable,
                cogs: canProfit ? cogs : null,
                profit: canProfit ? Math.round((taxable - cogs) * 100) / 100 : null,
              };
            });
            return { from, to, items, total: items.length };
          })
        );
      }
      case "pnl": {
        if (!canProfit) return apiError(403, "FORBIDDEN", "P&L for store.profit.view permission is required");
        return okJson(await getPnl(gymId, from, to));
      }
      case "stock":
      case "stock-valuation": {
        const data = await getStockValuation(gymId, canCost);
        return okJson({ ...data, items: data.items.map((i) => stripCost(i as unknown as Record<string, unknown>)) });
      }
      case "low-stock":
        return okJson({ items: await getLowStock(gymId) });
      case "reorder-suggestions": {
        const low = await getLowStock(gymId);
        const days = Math.min(180, Math.max(7, Number(sp.get("days") ?? 30) || 30));
        const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
        const velocity = await withTenant(gymId, async (tx) => {
          const data = await tx.execute(sql`
            select ${saleItems.productId} as product_id, coalesce(sum(${saleItems.qty}), 0) as qty
            from ${saleItems} join ${sales} on ${sales.id} = ${saleItems.saleId}
            where ${sales.gymId} = ${gymId} and ${sales.status}::text <> 'cancelled'
              and (${sales.createdAt} at time zone 'Asia/Kolkata')::date >= ${since}
            group by 1
          `);
          const list = (data as unknown as { rows?: Record<string, string>[] }).rows ?? (data as unknown as Record<string, string>[]);
          const m = new Map<string, number>();
          for (const r of Array.isArray(list) ? list : []) m.set(r.product_id, toNum(r.qty));
          return m;
        });
        const items = low.map((r) => {
          const sold = velocity.get(r.productId) ?? 0;
          const daily = sold / days;
          const target = Math.ceil(daily * 15);
          return { ...r, soldLastDays: sold, suggestedQty: Math.max(r.shortage, target) };
        });
        return okJson({ days, items, total: items.length });
      }
      case "expiry": {
        const daysRaw = Number(sp.get("days") ?? 90);
        const days = [30, 60, 90].includes(daysRaw) ? daysRaw : Math.max(0, daysRaw || 90);
        const all = await expiringBatches(gymId, days);
        const items = canCost ? all : all.map((r) => ({ ...r, costPrice: 0, value: 0 }));
        return okJson({
          days,
          items,
          totalValue: canCost ? items.reduce((s, r) => s + r.value, 0) : null,
          expiredCount: items.filter((r) => r.expired).length,
        });
      }
      case "dead-stock": {
        const days = Math.min(365, Math.max(7, Number(sp.get("days") ?? 60) || 60));
        const data = await getDeadStock(gymId, days);
        const items = canCost ? data : data.map((r) => stripCost(r as unknown as Record<string, unknown>));
        return okJson({ days, items, total: items.length });
      }
      case "gst": {
        const report = await getGstReport(gymId, sp.get("month") ?? undefined);
        if (!canProfit) {
          return okJson({ ...report, purchases: [], purchaseTotals: { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 } });
        }
        return okJson(report);
      }
      case "dues":
        return okJson({ items: await getDuesReport(gymId) });
      case "payables":
        return okJson({ items: await getPayablesReport(gymId) });
      case "returns": {
        const [summary, list] = await Promise.all([getReturnsReport(gymId, from, to), listSaleReturns(gymId, { from, to, limit: 500 })]);
        const reason = sp.get("reason");
        const items = reason ? list.filter((r) => (r.reason ?? "").toLowerCase().includes(reason.toLowerCase())) : list;
        return okJson({ from, to, summary, items, total: items.length });
      }
      case "discounts": {
        let rows = await getDiscountReport(gymId, from, to);
        const staffId = sp.get("staffId");
        if (staffId) rows = rows.filter((r) => r.staffId === staffId);
        return okJson({ from, to, items: rows, total: rows.length });
      }
      case "credit-notes": {
        const status = sp.get("status");
        const now = today;
        let rows = await listCreditNotes(gymId, { activeOnly: status === "active" });
        if (status === "used") rows = rows.filter((n) => !n.cancelledAt && n.balance <= 0.005);
        else if (status === "expired") rows = rows.filter((n) => !n.cancelledAt && n.expiresAt && n.expiresAt < now && n.balance > 0.005);
        else if (status === "active") rows = rows.filter((n) => !n.cancelledAt && n.balance > 0.005);
        return okJson({
          items: rows,
          total: rows.length,
          outstanding: rows.filter((n) => !n.cancelledAt).reduce((s, n) => s + n.balance, 0),
        });
      }
      default:
        return apiError(404, "UNKNOWN_REPORT", `Unknown report type: ${rawType}`);
    }
  } catch (e) {
    return storeApiError(e, "Report failed to load");
  }
}

void storeCreditNotes;
