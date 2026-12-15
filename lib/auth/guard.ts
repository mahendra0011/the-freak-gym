import { NextResponse } from "next/server";
import { getSessionUser } from "./session";
import { hasPermission, type Permission } from "./permissions";
import { permissionsForUser } from "./service";

export type ApiError = { code: string; message: string; details?: unknown };
type SessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

/**
 * Login-CSRF guard for credential-accepting API routes: requires a JSON
 * content type (a cross-site form cannot send one without a preflight) and,
 * when an Origin header is present, a same-host origin. Returns an error
 * response to return immediately, or null when the request may proceed.
 */
export function checkJsonPost(req: Request): NextResponse | null {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return apiError(415, "UNSUPPORTED_MEDIA_TYPE", "Send a JSON body");
  }
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      const requestUrl = new URL(req.url);
      if (originUrl.host !== requestUrl.host) {
        return apiError(403, "FORBIDDEN_ORIGIN", "Cross-origin request rejected");
      }
    } catch {
      return apiError(403, "FORBIDDEN_ORIGIN", "Cross-origin request rejected");
    }
  }
  return null;
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown
): NextResponse<ApiError> {
  return NextResponse.json({ code, message, details }, { status });
}

/**
 * Auth guard for route handlers.
 *   const auth = await requireApi("members.view");
 *   if ("response" in auth) return auth.response;
 *   const { user, perms } = auth;
 */
export async function requireApi(
  permission?: Permission
): Promise<{ user: SessionUser; perms: Permission[] } | { response: NextResponse }> {
  const user = await getSessionUser();
  if (!user) {
    return { response: apiError(401, "UNAUTHENTICATED", "Login required") };
  }

  const perms = await permissionsForUser(user);
  if (permission && !hasPermission({ role: user.role, perms }, permission)) {
    return {
      response: apiError(403, "FORBIDDEN", "You do not have permission for this action"),
    };
  }
  return { user, perms };
}
