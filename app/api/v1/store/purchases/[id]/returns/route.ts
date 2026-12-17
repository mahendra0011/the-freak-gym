import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createPurchaseReturn } from "@/lib/os/store/purchases";

type Body = {
  reason?: string | null;
  settlement?: "adjust_payable" | "refund" | "credit_note";
  returnDate?: string;
  items?: { purchaseItemId: string; batchId?: string | null; qty: number; rate?: number }[];
};

/** POST /api/v1/store/purchases/[id]/returns { reason?, settlement?, items:[{purchaseItemId, batchId?, qty, rate?}] } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.purchase");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<Body>(req);
  if ("response" in parsed) return parsed.response;
  const items = Array.isArray(parsed.body.items) ? parsed.body.items : [];
  if (!items.length) return apiError(422, "VALIDATION_ERROR", "items[] required");
  try {
    const res = await createPurchaseReturn(
      ctx.gymId,
      { userId: ctx.user.id, isOwner: ctx.user.role === "owner" },
      {
        purchaseId: id,
        reason: parsed.body.reason ?? null,
        settlement: parsed.body.settlement,
        returnDate: parsed.body.returnDate,
        items,
      }
    );
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Purchase return could not be saved");
  }
}
