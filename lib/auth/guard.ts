import { NextResponse } from "next/server";
import { getSessionUser } from "./session";
import { hasPermission, type Permission } from "./permissions";
import { permissionsForUser } from "./service";

export type ApiError = { code: string; message: string; details?: unknown };
type SessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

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
