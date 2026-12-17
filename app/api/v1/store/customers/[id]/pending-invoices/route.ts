import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { invoices, storeCustomers } from "@/lib/db/schema";
import { isUuid, okJson, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { toNum } from "@/lib/os/store/core";

/**
 * GET /api/v1/store/customers/[id]/pending-invoices
 * Pending membership invoices for a member-linked store customer — used by POS
 * to optionally link a store bill to were member's open membership invoice.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard(["store.pos", "store.customers", "store.dues.collect"]);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  try {
    const items = await withTenant(ctx.gymId, async (tx) => {
      const [cust] = await tx
        .select({ memberId: storeCustomers.memberId })
        .from(storeCustomers)
        .where(and(eq(storeCustomers.id, id), eq(storeCustomers.gymId, ctx.gymId), isNull(storeCustomers.deletedAt)))
        .limit(1);
      if (!cust?.memberId) return [];
      const rows = await tx
        .select({
          invoiceId: invoices.id,
          invoiceNo: invoices.invoiceNo,
          total: invoices.total,
          issuedAt: invoices.issuedAt,
          paid: sql<string>`(
            select coalesce(sum(p.amount), 0)::text from payments p
            where p.invoice_id = ${invoices.id} and p.status in ('paid','refunded')
          )`,
        })
        .from(invoices)
        .where(
          and(
            eq(invoices.gymId, ctx.gymId),
            eq(invoices.memberId, cust.memberId),
            inArray(invoices.status, ["issued", "partially_paid"])
          )
        )
        .orderBy(asc(invoices.issuedAt))
        .limit(10);
      return rows
        .map((r) => {
          const total = toNum(r.total);
          const paid = toNum(r.paid);
          const remaining = Math.round((total - paid) * 100) / 100;
          return {
            invoiceId: r.invoiceId,
            invoiceNo: r.invoiceNo,
            total,
            paid,
            remaining,
            issuedAt: r.issuedAt instanceof Date ? r.issuedAt.toISOString() : String(r.issuedAt ?? ""),
          };
        })
        .filter((r) => r.remaining > 0.01);
    });
    return okJson({ items, total: items.length });
  } catch (e) {
    return storeApiError(e, "Pending invoices failed to load");
  }
}
