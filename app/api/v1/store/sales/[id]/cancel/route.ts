import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { resolveStoreActor } from "@/lib/os/store/actor";
import { cancelSale } from "@/lib/os/store/pos";

/** POST /api/v1/store/sales/[id]/cancel { reason, approval? } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.sales.cancel");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ reason?: string; approval?: { pin: string; managerUserId?: string | null } | null }>(req);
  if ("response" in parsed) return parsed.response;
  const reason = String(parsed.body.reason ?? "").trim();
  if (!reason) return apiError(422, "REASON_REQUIRED", "Cancel reason required");
  try {
    const actor = await resolveStoreActor(ctx.gymId, { id: ctx.user.id, role: ctx.user.role });
    await cancelSale(ctx.gymId, actor, id, { reason, approval: parsed.body.approval ?? null });
    return okJson({ id, status: "cancelled" });
  } catch (e) {
    return storeApiError(e, "Sale could not be cancelled");
  }
}
