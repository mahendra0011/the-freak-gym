import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth/session";

export async function POST(req: Request) {
  // Login-CSRF counterpart: a cross-site form must not be able to log the
  // victim out. Reject mismatched Origin when one is present.
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(req.url).host) {
        return NextResponse.json(
          { code: "FORBIDDEN_ORIGIN", message: "Cross-origin request rejected" },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { code: "FORBIDDEN_ORIGIN", message: "Cross-origin request rejected" },
        { status: 403 }
      );
    }
  }
  await destroySession();
  return NextResponse.json({ data: { ok: true } });
}
