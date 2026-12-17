import { apiError } from "@/lib/auth/guard";
import { withTenant } from "@/lib/db/client";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { getStoreSettings, updateStoreSettings } from "@/lib/os/store/core";

/**
 * POST /api/v1/store/settings/logo { url } — set (or clear with url:"") the store logo.
 * Upload the image via /api/v1/media/upload first and pass the returned URL.
 */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.settings");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ url?: string | null }>(req);
  if ("response" in parsed) return parsed.response;
  const url = String(parsed.body.url ?? "").trim();
  if (url && !/^https?:\/\//i.test(url) && !url.startsWith("/")) {
    return apiError(422, "VALIDATION_ERROR", "Valid image URL required");
  }
  try {
    const settings = await withTenant(ctx.gymId, (tx) =>
      updateStoreSettings(tx, ctx.gymId, ctx.user.id, { logoUrl: url })
    );
    return okJson({ logoUrl: settings.logoUrl });
  } catch (e) {
    return storeApiError(e, "Logo could not be saved");
  }
}

/** GET /api/v1/store/settings/logo */
export async function GET() {
  const ctx = await storeApiGuard("store.settings");
  if ("response" in ctx) return ctx.response;
  try {
    const s = await getStoreSettings(ctx.gymId);
    return okJson({ logoUrl: s.logoUrl });
  } catch (e) {
    return storeApiError(e, "Logo failed to load");
  }
}
