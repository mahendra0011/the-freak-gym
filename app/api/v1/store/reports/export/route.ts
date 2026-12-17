import { apiError } from "@/lib/auth/guard";
import { canDo, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { storeExpenseSummary } from "@/lib/os/store/expenses";
import { todayIST } from "@/lib/os/membership";
import { listPurchases } from "@/lib/os/store/purchases";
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
import { csvResponse, toCsv } from "@/lib/os/csv";

type Cell = string | number | null | undefined;

/**
 * GET /api/v1/store/reports/export?kind=<report>&format=csv|xlsx&from=&to=&month=
 * kind: pnl | sales | products | gst | dues | payables | returns | discounts |
 *       staff | stock | stock-valuation | low | dead | expenses | purchases
 */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.export", "store.reports"]);
  if ("response" in ctx) return ctx.response;
  const sp = new URL(req.url).searchParams;
  const kind = (sp.get("kind") ?? "sales").toLowerCase();
  const format = sp.get("format") === "xlsx" ? "xlsx" : "csv";
  const gymId = ctx.gymId;
  const today = todayIST();
  const month = monthBounds(sp.get("month") ?? undefined);
  const isDate = (s: string | null): s is string => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s));
  const from = isDate(sp.get("from")) ? (sp.get("from") as string) : month.from;
  const to = isDate(sp.get("to")) ? (sp.get("to") as string) : today;
  const stamp = today;
  const canProfit = canDo(ctx, "store.profit.view");
  const canCost = canDo(ctx, "store.cost.view");

  const send = (headers: string[], data: Cell[][], base: string, sheet: string) => {
    if (format === "xlsx") {
      const rows = data.map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])));
      // xlsxResponse is sync and returns a Response
      return import("@/lib/os/xlsx").then(({ xlsxResponse }) => xlsxResponse(rows, `${base}-${stamp}.xlsx`, sheet));
    }
    return Promise.resolve(csvResponse(toCsv([headers, ...data]), `${base}-${stamp}.csv`));
  };

  try {
    switch (kind) {
      case "pnl": {
        if (!canProfit) return apiError(403, "FORBIDDEN", "P&L export for store.profit.view permission is required");
        const p = await getPnl(gymId, from, to);
        const rows: Cell[][] = [
          ["Gross sales (taxable)", p.grossSales],
          ["Less: sale returns (taxable)", p.returns],
          ["Net sales", p.netSales],
          ["Less: COGS", p.cogs],
          ["Gross profit", p.grossProfit],
          ...p.expenseByCategory.map((e): Cell[] => [`Expense: ${e.category}`, e.amount]),
          ["Less: store expenses (total)", p.expenses],
          ["Net profit", p.netProfit],
          ["GST collected (informational)", p.taxCollected],
          ["Period from", from],
          ["Period to", to],
        ];
        return await send(["line_item", "amount"], rows, "store-pnl", "Store P&L");
      }
      case "sales": {
        const s = await getSalesReport(gymId, from, to);
        const rows: Cell[][] = s.byDay.map((d) => [d.date, d.bills, d.discount, d.tax, d.net]);
        return await send(["date", "bills", "discount", "gst", "net_sales"], rows, "store-sales-daily", "Sales");
      }
      case "products": {
        const rows = await getProductReport(gymId, from, to, canProfit);
        const headers = ["product", "sku", "qty_sold", "returned_qty", "revenue", "taxable", ...(canProfit ? ["cogs", "profit"] : [])];
        const data: Cell[][] = rows.map((r) => [
          r.name,
          r.sku ?? "",
          r.qty,
          r.returnsQty,
          r.revenue,
          r.taxable,
          ...(canProfit ? [r.cogs ?? 0, r.profit ?? 0] : []),
        ]);
        return await send(headers, data, "store-products", "Products");
      }
      case "gst": {
        const g = await getGstReport(gymId, month.month);
        const rows: Cell[][] = [
          ...g.b2c.map((r): Cell[] => ["SALE", r.gstPercent, r.taxable, r.cgst, r.sgst, r.igst, r.total]),
          ...g.hsn.map((r): Cell[] => [`HSN ${r.hsnCode}`, r.gstPercent, r.taxable, r.cgst, r.sgst, r.igst, r.taxable + r.cgst + r.sgst + r.igst]),
          ...(canProfit ? g.purchases.map((r): Cell[] => ["PURCHASE", r.gstPercent, r.taxable, r.cgst, r.sgst, r.igst, r.total]) : []),
        ];
        return await send(["section", "gst_percent", "taxable", "cgst", "sgst", "igst", "total"], rows, `store-gst-${month.month}`, "GST");
      }
      case "dues": {
        const rows = await getDuesReport(gymId);
        return await send(
          ["customer", "phone", "bills", "due", "current", "1_30_days", "31_60_days", "60_plus_days", "oldest_due", "credit_limit"],
          rows.map((r): Cell[] => [r.name, r.phone ?? "", r.bills, r.due, r.current, r.d1_30, r.d31_60, r.d60plus, r.oldestDueDate ?? "", r.creditLimit]),
          "store-dues",
          "Customer Dues"
        );
      }
      case "payables": {
        const rows = await getPayablesReport(gymId);
        return await send(
          ["supplier", "phone", "bills", "due", "advance", "outstanding", "oldest_bill"],
          rows.map((r): Cell[] => [r.name, r.phone ?? "", r.bills, r.due, r.advance, r.outstanding, r.oldestDate ?? ""]),
          "store-payables",
          "Supplier Payables"
        );
      }
      case "returns": {
        const rows = await getReturnsReport(gymId, from, to);
        return await send(
          ["refund_mode", "returns", "return_value", "refunded", "adjusted_against_due"],
          rows.map((r): Cell[] => [r.mode, r.returns, r.total, r.refunded, r.restored]),
          "store-returns",
          "Returns"
        );
      }
      case "discounts": {
        const rows = await getDiscountReport(gymId, from, to);
        return await send(
          ["staff", "bills", "total_discount", "discount_percent", "net_sales", "manager_approvals"],
          rows.map((r): Cell[] => [r.name, r.bills, r.discount, r.discountPct, r.net, r.approvals]),
          "store-discounts",
          "Discounts"
        );
      }
      case "staff": {
        const rows = await getStaffReport(gymId, from, to);
        return await send(
          ["staff", "bills", "sales", "discount", "commission"],
          rows.map((r): Cell[] => [r.name, r.bills, r.sales, r.discount, r.commission]),
          "store-staff",
          "Staff"
        );
      }
      case "stock":
      case "stock-valuation": {
        const v = await getStockValuation(gymId, canCost);
        return await send(
          ["product", "sku", "category", "stock", "unit", "reorder_level", "low", ...(canCost ? ["cost", "cost_value"] : []), "selling_value"],
          v.items.map((i): Cell[] => [
            i.name,
            i.sku ?? "",
            i.categoryName ?? "",
            i.stock,
            i.unit,
            i.reorderLevel,
            i.low ? "yes" : "no",
            ...(canCost ? [i.cost ?? 0, i.stockValueCost ?? 0] : []),
            i.stockValueSelling,
          ]),
          "store-stock-valuation",
          "Stock Valuation"
        );
      }
      case "low":
      case "low-stock": {
        const rows = await getLowStock(gymId);
        return await send(
          ["product", "sku", "stock", "reorder_level", "shortage"],
          rows.map((r): Cell[] => [r.name, r.sku ?? "", r.stock, r.reorderLevel, r.shortage]),
          "store-low-stock",
          "Low Stock"
        );
      }
      case "dead":
      case "dead-stock": {
        const rows = await getDeadStock(gymId, 60);
        return await send(
          ["product", "stock", ...(canCost ? ["cost_per_unit", "blocked_value"] : [])],
          rows.map((r): Cell[] => [r.name, r.stock, ...(canCost ? [r.cost, r.valueBlocked] : [])]),
          "store-dead-stock",
          "Dead Stock"
        );
      }
      case "expenses": {
        const s = await storeExpenseSummary(gymId, from, to);
        return await send(
          ["category", "amount"],
          s.byCategory.map((c): Cell[] => [c.category, c.amount]),
          "store-expenses",
          "Store Expenses"
        );
      }
      case "purchases": {
        const supplierId = sp.get("supplierId") || undefined;
        const rows = await listPurchases(gymId, { from, to, supplierId, status: sp.get("status") || undefined, limit: 1000 });
        return await send(
          ["purchase_no", "supplier", "supplier_invoice", "date", "items", "total", "paid", "due", "status"],
          rows.map((p): Cell[] => [p.purchaseNo, p.supplierName, p.supplierInvoiceNo ?? "", p.purchaseDate, p.itemCount, p.total, p.paid, p.due, p.status]),
          "store-purchases",
          "Purchases"
        );
      }
      default:
        return apiError(400, "UNKNOWN_KIND", `Unknown export kind: ${kind}`);
    }
  } catch (e) {
    return storeApiError(e, "Export fail done");
  }
}
