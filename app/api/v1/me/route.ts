import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth/guard";

/** Current session user (id, gym, role, effective permissions). */
export async function GET() {
  const auth = await requireApi();
  if ("response" in auth) return auth.response;

  const { user, perms } = auth;
  return NextResponse.json({
    data: {
      user: { id: user.id, name: user.name, role: user.role },
      gymId: user.gymId,
      permissions: perms,
    },
  });
}
