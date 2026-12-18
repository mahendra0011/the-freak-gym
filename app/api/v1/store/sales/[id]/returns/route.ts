import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { resolveStoreActor } from "@/lib/os/store/actor";
import { createSaleReturn, type ReturnInput } from "@/lib/os/store/pos";

/** POST /api/v1/store/sales/[id]/returns */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.sales.refund");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<Omit<ReturnInput, "saleId">>(req);
  if ("response" in parsed) return parsed.response;
  try {
    const actor = await resolveStoreActor(ctx.gymId, { id: ctx.user.id, role: ctx.user.role });
    const res = await createSaleReturn(ctx.gymId, actor, { ...parsed.body, saleId: id });
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Return could not be processed");
  }
}
