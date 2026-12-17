import { okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { storeExpenseSummary } from "@/lib/os/store/expenses";
import { monthBounds } from "@/lib/os/store/reports";
import { todayIST } from "@/lib/os/membership";

/** GET /api/v1/store/expenses/summary?month=YYYY-MM or ?from=&to= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.expenses", "store.reports"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    const mb = monthBounds(sp.get("month") ?? undefined);
    const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.get("from") ?? "") ? (sp.get("from") as string) : mb.from;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.get("to") ?? "") ? (sp.get("to") as string) : todayIST();
    const summary = await storeExpenseSummary(ctx.gymId, from, to);
    return okJson({ from, to, ...summary });
  } catch (e) {
    return storeApiError(e, "Expense summary failed to load");
  }
}
