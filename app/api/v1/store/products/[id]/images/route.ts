import { apiError } from "@/lib/auth/guard";
import { isUuid, okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getProduct, updateProduct } from "@/lib/os/store/products";

/** POST /api/v1/store/products/[id]/images { url } or { urls: string[] } — attach up to 5 images. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");
  const parsed = await readJsonBody<{ url?: string; urls?: string[] }>(req);
  if ("response" in parsed) return parsed.response;
  const incoming = [
    ...(Array.isArray(parsed.body.urls) ? parsed.body.urls : []),
    ...(typeof parsed.body.url === "string" ? [parsed.body.url] : []),
  ]
    .map((u) => String(u ?? "").trim())
    .filter((u) => /^https?:\/\//i.test(u) || u.startsWith("/"));
  if (!incoming.length) return apiError(422, "VALIDATION_ERROR", "Valid image URL required");
  try {
    const product = await getProduct(ctx.gymId, id);
    if (!product) return apiError(404, "NOT_FOUND", "Product not found");
    const current = product.images.map((i) => i.url);
    const merged = [...current, ...incoming].slice(0, 5);
    await updateProduct(ctx.gymId, ctx.user.id, id, { images: merged });
    return okJson({ images: merged.map((url, i) => ({ url, sortOrder: i })) }, 201);
  } catch (e) {
    return storeApiError(e, "Image could not be added");
  }
}
