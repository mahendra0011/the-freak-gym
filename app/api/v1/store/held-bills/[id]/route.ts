import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { deleteHeldBill } from "@/lib/os/store/pos";

/** DELETE /api/v1/store/held-bills/[id] */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.pos");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    await deleteHeldBill(ctx.gymId, ctx.user.id, id, ctx.user.role === "owner");
    return okJson({ id, deleted: true });
  } catch (e) {
    return storeApiError(e, "Held bill could not be deleted");
  }
}
