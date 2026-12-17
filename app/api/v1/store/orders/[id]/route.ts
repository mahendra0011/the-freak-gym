import { apiError } from "@/lib/auth/guard";
import { canDo, isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import {
  cancelOrderByAdmin,
  completeOrder,
  confirmMemberOrder,
  markOrderReady,
  rejectMemberOrder,
  requestOrderCorrection,
} from "@/lib/os/store/member-orders";

/**
 * POST /api/v1/store/orders/[id]
 * Body: { action: "confirm" | "reject" | "request_correction" | "ready" | "complete" | "cancel", reason?, pickupCode? }
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.pos");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const body = (await req.json()) as { action?: string; reason?: string; pickupCode?: string };
    switch (body.action) {
      case "confirm":
        await confirmMemberOrder(ctx.gymId, ctx.user.id, id);
        return okJson({ ok: true });
      case "reject":
        await rejectMemberOrder(ctx.gymId, ctx.user.id, id, String(body.reason ?? ""));
        return okJson({ ok: true });
      case "request_correction":
        await requestOrderCorrection(ctx.gymId, ctx.user.id, id, String(body.reason ?? ""));
        return okJson({ ok: true });
      case "ready":
        await markOrderReady(ctx.gymId, ctx.user.id, id);
        return okJson({ ok: true });
      case "complete":
        await completeOrder(ctx.gymId, ctx.user.id, id, String(body.pickupCode ?? ""));
        return okJson({ ok: true });
      case "cancel":
        if (!canDo(ctx, "store.sales.cancel")) return apiError(403, "FORBIDDEN", "Cancel permission not is");
        await cancelOrderByAdmin(ctx.gymId, ctx.user.id, id, String(body.reason ?? ""));
        return okJson({ ok: true });
      default:
        return apiError(400, "INVALID_ACTION", "Invalid action");
    }
  } catch (e) {
    return storeApiError(e, "Order could not be updated");
  }
}
