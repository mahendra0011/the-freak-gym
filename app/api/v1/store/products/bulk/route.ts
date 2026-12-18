import { and, eq } from "drizzle-orm";
import { apiError } from "@/lib/auth/guard";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { storeBrands, storeCategories } from "@/lib/db/schema";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { StoreError } from "@/lib/os/store/core";
import { deleteProduct, getProduct, updateProduct, type ProductInput } from "@/lib/os/store/products";

const ACTIONS = [
  "activate",
  "deactivate",
  "delete",
  "show_in_member",
  "hide_in_member",
  "set_category",
  "set_brand",
  "price_percent",
] as const;
type BulkAction = (typeof ACTIONS)[number];

/**
 * POST /api/v1/store/products/bulk
 * { ids: string[], action: BulkAction, value?: string | number | null }
 *  - activate | deactivate | delete
 *  - show_in_member | hide_in_member
 *  - set_category | set_brand  (value = id or null to clear)
 *  - price_percent             (value = -90..500, e.g. 10 = +10% on selling & member price)
 */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ ids?: unknown; action?: unknown; value?: unknown }>(req);
  if ("response" in parsed) return parsed.response;
  const action = parsed.body.action as BulkAction;
  if (!ACTIONS.includes(action)) {
    return apiError(422, "VALIDATION_ERROR", `action must be one of: ${ACTIONS.join(" | ")}`);
  }
  const ids = (Array.isArray(parsed.body.ids) ? parsed.body.ids : []).filter((x): x is string => typeof x === "string" && isUuid(x)).slice(0, 500);
  if (!ids.length) return apiError(422, "VALIDATION_ERROR", "ids[] required");

  const rawValue = parsed.body.value;
  let patch: Partial<ProductInput> = {};
  let pricePct = 0;
  try {
    if (action === "activate" || action === "deactivate") {
      patch = { status: action === "activate" ? "active" : "inactive" };
    } else if (action === "show_in_member" || action === "hide_in_member") {
      patch = { showInMemberApp: action === "show_in_member" };
    } else if (action === "set_category" || action === "set_brand") {
      let id: string | null = null;
      if (rawValue != null && String(rawValue).trim() !== "") {
        if (typeof rawValue !== "string" || !isUuid(rawValue)) {
          return apiError(422, "VALIDATION_ERROR", "value must be a valid id or empty to clear");
        }
        id = rawValue;
        if (!isDbConfigured()) return apiError(503, "DB_NOT_CONFIGURED", "Database is not configured");
        const found = await withTenant(ctx.gymId, async (tx) => {
          if (action === "set_category") {
            const [row] = await tx
              .select({ id: storeCategories.id })
              .from(storeCategories)
              .where(and(eq(storeCategories.id, id!), eq(storeCategories.gymId, ctx.gymId)))
              .limit(1);
            return row ?? null;
          }
          const [row] = await tx
            .select({ id: storeBrands.id })
            .from(storeBrands)
            .where(and(eq(storeBrands.id, id!), eq(storeBrands.gymId, ctx.gymId)))
            .limit(1);
          return row ?? null;
        });
        if (!found) {
          return apiError(422, "VALIDATION_ERROR", action === "set_category" ? "Category not found in this gym" : "Brand not found in this gym");
        }
      }
      patch = action === "set_category" ? { categoryId: id } : { brandId: id };
    } else if (action === "price_percent") {
      pricePct = Number(rawValue);
      if (!Number.isFinite(pricePct) || pricePct === 0 || pricePct < -90 || pricePct > 500) {
        return apiError(422, "VALIDATION_ERROR", "value must be a non-zero percentage between -90 and 500");
      }
    }
  } catch (e) {
    return storeApiError(e, "Bulk action failed");
  }

  try {
    const results: { id: string; ok: boolean; code?: string; message?: string }[] = [];
    for (const id of ids) {
      try {
        if (action === "delete") {
          await deleteProduct(ctx.gymId, ctx.user.id, id);
        } else if (action === "price_percent") {
          const current = await getProduct(ctx.gymId, id);
          if (!current) throw new StoreError("NOT_FOUND", "Product not found", 404);
          const factor = 1 + pricePct / 100;
          const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
          const nextSelling = Math.max(0, round2((current.sellingPrice || current.mrp) * factor));
          const nextMember = current.memberPrice != null ? Math.max(0, round2(current.memberPrice * factor)) : null;
          await updateProduct(ctx.gymId, ctx.user.id, id, { sellingPrice: nextSelling, memberPrice: nextMember });
        } else {
          await updateProduct(ctx.gymId, ctx.user.id, id, patch);
        }
        results.push({ id, ok: true });
      } catch (e) {
        results.push({
          id,
          ok: false,
          code: e instanceof StoreError ? e.code : "ERROR",
          message: e instanceof StoreError ? e.message : "Failed",
        });
      }
    }
    return okJson({ results, updated: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length });
  } catch (e) {
    return storeApiError(e, "Bulk action failed");
  }
}
