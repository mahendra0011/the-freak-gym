import { okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getDuesReport } from "@/lib/os/store/reports";

/** GET /api/v1/store/dues?bucket=0-7|8-30|30+&q= — customer-wise outstanding with aging buckets. */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.dues.collect", "store.reports"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    let rows = await getDuesReport(ctx.gymId);
    const bucket = sp.get("bucket");
    if (bucket === "0-7") rows = rows.filter((r) => r.current > 0.005);
    else if (bucket === "8-30") rows = rows.filter((r) => r.d1_30 > 0.005);
    else if (bucket === "30+") rows = rows.filter((r) => r.d31_60 + r.d60plus > 0.005);
    const q = (sp.get("q") ?? "").trim().toLowerCase();
    if (q) rows = rows.filter((r) => r.name.toLowerCase().includes(q) || (r.phone ?? "").includes(q));
    return okJson({
      items: rows,
      total: rows.length,
      totals: {
        due: rows.reduce((s, r) => s + r.due, 0),
        current: rows.reduce((s, r) => s + r.current, 0),
        d1_30: rows.reduce((s, r) => s + r.d1_30, 0),
        d31_60: rows.reduce((s, r) => s + r.d31_60, 0),
        d60plus: rows.reduce((s, r) => s + r.d60plus, 0),
      },
    });
  } catch (e) {
    return storeApiError(e, "Dues failed to load");
  }
}
