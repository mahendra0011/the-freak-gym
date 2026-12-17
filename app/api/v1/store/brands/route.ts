import { apiError } from "@/lib/auth/guard";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createBrand, listBrands } from "@/lib/os/store/catalog";

/** GET /api/v1/store/brands?q= */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.products", "store.pos"]);
  if ("response" in ctx) return ctx.response;
  try {
    const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase();
    let rows = await listBrands(ctx.gymId);
    if (q) rows = rows.filter((b) => b.name.toLowerCase().includes(q));
    return okJson({ items: rows, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Brands failed to load");
  }
}

/** POST /api/v1/store/brands { name, logoUrl? } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ name?: string; logoUrl?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  if (!parsed.body.name?.trim()) return apiError(422, "VALIDATION_ERROR", "Brand name required");
  try {
    const res = await createBrand(ctx.gymId, ctx.user.id, { name: parsed.body.name, logoUrl: parsed.body.logoUrl ?? null });
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Brand could not be saved");
  }
}
