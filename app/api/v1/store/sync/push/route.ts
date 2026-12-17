import { apiError } from "@/lib/auth/guard";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { resolveStoreActor } from "@/lib/os/store/actor";
import { StoreError } from "@/lib/os/store/core";
import { checkout, type CheckoutInput } from "@/lib/os/store/pos";

/** POST /api/v1/store/sync/push { sales: CheckoutInput[] } — per-sale results. */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.pos");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ sales?: CheckoutInput[] }>(req);
  if ("response" in parsed) return parsed.response;
  const sales = Array.isArray(parsed.body.sales) ? parsed.body.sales : [];
  if (!sales.length) return apiError(422, "VALIDATION_ERROR", "sales[] required");
  try {
    const actor = await resolveStoreActor(ctx.gymId, { id: ctx.user.id, role: ctx.user.role });
    const results: { clientUuid: string | null; status: "created" | "duplicate" | "rejected"; saleId?: string; invoiceNo?: string; code?: string; message?: string }[] = [];
    for (const s of sales) {
      const clientUuid = s.clientUuid ?? null;
      try {
        const sale = await checkout(ctx.gymId, actor, s);
        results.push({ clientUuid, status: "created", saleId: sale.id, invoiceNo: sale.invoiceNo });
      } catch (e) {
        if (e instanceof StoreError) {
          if (e.code === "DUPLICATE_CLIENT_UUID" && e.details && typeof e.details === "object" && "saleId" in e.details) {
            const d = e.details as { saleId?: string; invoiceNo?: string };
            results.push({ clientUuid, status: "duplicate", saleId: d.saleId, invoiceNo: d.invoiceNo });
          } else {
            results.push({ clientUuid, status: "rejected", code: e.code, message: e.message });
          }
        } else {
          console.error("[store sync push]", e);
          results.push({ clientUuid, status: "rejected", code: "INTERNAL_ERROR", message: "Sale could not be processed" });
        }
      }
    }
    return okJson({ results });
  } catch (e) {
    return storeApiError(e, "Sync push fail done");
  }
}
