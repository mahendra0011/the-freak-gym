import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { verifyApprovalPin } from "@/lib/os/store/core";

/**
 * POST /api/v1/store/approvals/verify-pin { pin, managerUserId? }
 * Verifies a manager approval PIN (lockout after repeated failures is handled by core).
 */
export async function POST(req: Request) {
  const ctx = await storeApiGuard(["store.pos", "store.sales.cancel", "store.sales.refund", "store.stock.adjust"]);
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ pin?: string; managerUserId?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  if (!parsed.body.pin) return apiError(422, "VALIDATION_ERROR", "PIN required");
  try {
    const res = await withTenant(ctx.gymId, (tx) =>
      verifyApprovalPin(tx, ctx.gymId, { pin: String(parsed.body.pin), managerUserId: parsed.body.managerUserId ?? null })
    );
    return okJson({ approved: true, managerUserId: res.userId, approverName: res.name });
  } catch (e) {
    return storeApiError(e, "PIN verification failed");
  }
}
