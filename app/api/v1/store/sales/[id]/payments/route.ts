import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { resolveStoreActor } from "@/lib/os/store/actor";
import { collectPayment, type StorePaymentMode } from "@/lib/os/store/pos";

type PayInput = {
  payments?: { mode: Exclude<StorePaymentMode, "store_credit">; amount: number; reference?: string | null }[];
  amount?: number;
  mode?: Exclude<StorePaymentMode, "store_credit">;
  reference?: string | null;
};

/** POST /api/v1/store/sales/[id]/payments — collect due (single or split payments). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.dues.collect");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<PayInput>(req);
  if ("response" in parsed) return parsed.response;
  const b = parsed.body;
  const payments = Array.isArray(b.payments)
    ? b.payments
    : b.mode && b.amount !== undefined
      ? [{ mode: b.mode, amount: Number(b.amount), reference: b.reference ?? null }]
      : [];
  if (!payments.length || payments.some((p) => !(Number(p.amount) > 0))) {
    return apiError(422, "EMPTY_PAYMENT", "Payment amount required");
  }
  try {
    const actor = await resolveStoreActor(ctx.gymId, { id: ctx.user.id, role: ctx.user.role });
    const res = await collectPayment(ctx.gymId, actor, id, payments);
    return okJson(res);
  } catch (e) {
    return storeApiError(e, "Payment could not be collected");
  }
}
