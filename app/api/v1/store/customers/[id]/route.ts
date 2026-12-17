import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { listCreditNotes, listCustomers, updateCustomer } from "@/lib/os/store/pos";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/v1/store/customers/[id] — profile + totals + credit notes. */
export async function GET(_req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.customers");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const rows = await listCustomers(ctx.gymId, { limit: 5000 });
    const customer = rows.find((c) => c.id === id);
    if (!customer) return apiError(404, "NOT_FOUND", "Customer not found");
    const creditNotes = await listCreditNotes(ctx.gymId, { customerId: id });
    return okJson({ ...customer, creditNotes });
  } catch (e) {
    return storeApiError(e, "Customer failed to load");
  }
}

/** PATCH /api/v1/store/customers/[id] */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await storeApiGuard("store.customers");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ name?: string | null; phone?: string | null; email?: string | null; creditLimit?: number; creditDays?: number; notes?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  try {
    await updateCustomer(ctx.gymId, ctx.user.id, id, parsed.body);
    return okJson({ id });
  } catch (e) {
    return storeApiError(e, "Customer could not be updated");
  }
}
