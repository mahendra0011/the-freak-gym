import { apiError } from "@/lib/auth/guard";
import { canDo, isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import {
  cancelOrderByAdmin,
  completeOrder,
  confirmMemberOrder,
  markOrderReady,
  recordOrderPayment,
  rejectMemberOrder,
  requestOrderCorrection,
  updateOrderItemQty,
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
    const body = (await req.json()) as { action?: string; reason?: string; pickupCode?: string; amount?: number; itemId?: string; qty?: number };
    // Granular order permissions (store.pos backward-compatible superset).
    const canVerify = canDo(ctx, "store.orders.verify") || canDo(ctx, "store.pos");
    const canManage = canDo(ctx, "store.orders.manage") || canDo(ctx, "store.pos");
    switch (body.action) {
      case "confirm":
        if (!canVerify) return apiError(403, "FORBIDDEN", "Payment verify permission required");
        await confirmMemberOrder(ctx.gymId, ctx.user.id, id);
        return okJson({ ok: true });
      case "record_payment": {
        if (!canVerify) return apiError(403, "FORBIDDEN", "Payment verify permission required");
        const res = await recordOrderPayment(ctx.gymId, ctx.user.id, id, { amount: Number(body.amount), mode: "cash" });
        return okJson(res);
      }
      case "edit_item": {
        if (!canManage) return apiError(403, "FORBIDDEN", "Orders manage permission required");
        if (!body.itemId) return apiError(400, "INVALID_BODY", "Item required");
        await updateOrderItemQty(ctx.gymId, ctx.user.id, id, body.itemId, Number(body.qty));
        return okJson({ ok: true });
      }
      case "reject":
        if (!canManage) return apiError(403, "FORBIDDEN", "Orders manage permission required");
        await rejectMemberOrder(ctx.gymId, ctx.user.id, id, String(body.reason ?? ""));
        return okJson({ ok: true });
      case "request_correction":
        if (!canManage) return apiError(403, "FORBIDDEN", "Orders manage permission required");
        await requestOrderCorrection(ctx.gymId, ctx.user.id, id, String(body.reason ?? ""));
        return okJson({ ok: true });
      case "ready":
        if (!canVerify) return apiError(403, "FORBIDDEN", "Order handover permission required");
        await markOrderReady(ctx.gymId, ctx.user.id, id);
        return okJson({ ok: true });
      case "complete":
        if (!canVerify) return apiError(403, "FORBIDDEN", "Order handover permission required");
        await completeOrder(ctx.gymId, ctx.user.id, id, String(body.pickupCode ?? ""));
        return okJson({ ok: true });
      case "cancel":
        if (!canDo(ctx, "store.sales.cancel")) return apiError(403, "FORBIDDEN", "Cancel permission missing");
        await cancelOrderByAdmin(ctx.gymId, ctx.user.id, id, String(body.reason ?? ""));
        return okJson({ ok: true });
      default:
        return apiError(400, "INVALID_ACTION", "Invalid action");
    }
  } catch (e) {
    return storeApiError(e, "Order could not be updated");
  }
}
