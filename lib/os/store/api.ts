import { NextResponse } from "next/server";
import { apiError, checkJsonPost, requireApi } from "@/lib/auth/guard";
import { hasPermission, type Permission, type Role } from "@/lib/auth/permissions";
import { isDbConfigured } from "@/lib/db/client";
import { StoreError } from "./core";

type ApiUser = Extract<Awaited<ReturnType<typeof requireApi>>, { user: unknown }>["user"];

export type StoreApiOk = { user: ApiUser; perms: Permission[]; gymId: string };

/**
 * Shared guard for `/api/v1/store/*`: signed-in user, at least one of the
 * given permissions, gym assigned, DB configured. Returns `{ response }` on
 * failure or the resolved context on success.
 */
export async function storeApiGuard(perms: Permission | Permission[]): Promise<StoreApiOk | { response: NextResponse }> {
  const auth = await requireApi();
  if ("response" in auth) return auth;
  const list = Array.isArray(perms) ? perms : [perms];
  const allowed = list.some((p) => hasPermission({ role: auth.user.role, perms: auth.perms }, p));
  if (!allowed) {
    return { response: apiError(403, "FORBIDDEN", "You do not have permission for this action") };
  }
  if (!auth.user.gymId) {
    return { response: apiError(400, "NO_GYM", "No gym is assigned to this account") };
  }
  if (!isDbConfigured()) {
    return { response: apiError(503, "DB_NOT_CONFIGURED", "Database is not configured yet") };
  }
  return { user: auth.user, perms: auth.perms, gymId: auth.user.gymId };
}

export function canDo(ctx: { perms: Permission[]; user: { role: Role } }, perm: Permission): boolean {
  return hasPermission({ role: ctx.user.role, perms: ctx.perms }, perm);
}

export function storeApiError(e: unknown, fallback = "Something went wrong"): NextResponse {
  if (e instanceof StoreError) {
    return apiError(e.status, e.code, e.message, e.details);
  }
  console.error("[store api]", e);
  return apiError(500, "INTERNAL_ERROR", fallback);
}

/** Parse a JSON body for POST/PATCH with the login-CSRF content-type check. */
export async function readJsonBody<T = Record<string, unknown>>(req: Request): Promise<{ body: T } | { response: NextResponse }> {
  const bad = checkJsonPost(req);
  if (bad) return { response: bad };
  try {
    const body = (await req.json()) as T;
    if (!body || typeof body !== "object") {
      return { response: apiError(400, "INVALID_BODY", "Request body must be a JSON object") };
    }
    return { body };
  } catch {
    return { response: apiError(400, "INVALID_JSON", "Request body must be valid JSON") };
  }
}

export function okJson(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

/** Remove cost fields from product payloads when the caller cannot see cost. */
export function stripCost<T extends Record<string, unknown>>(row: T): Omit<T, "costPrice" | "avgCost"> {
  const { costPrice: _c, avgCost: _a, ...rest } = row;
  void _c;
  void _a;
  return rest;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

export function badId(): NextResponse {
  return apiError(400, "INVALID_ID", "Invalid id");
}
