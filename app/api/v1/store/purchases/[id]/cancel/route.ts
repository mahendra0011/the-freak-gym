import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { cancelPurchase } from "@/lib/os/store/purchases";

/** POST /api/v1/store/purchases/[id]/cancel { reason } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ reason?: string }>(req);
  if ("response" in parsed) return parsed.response;
  const reason = String(parsed.body.reason ?? "").trim();
  if (!reason) return apiError(422, "REASON_REQUIRED", "Cancel reason required");
  try {
    await cancelPurchase(ctx.gymId, ctx.user.id, id, reason);
    return okJson({ id, status: "cancelled" });
  } catch (e) {
    return storeApiError(e, "Purchase could not be cancelled");
  }
}
