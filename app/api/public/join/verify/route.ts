import { NextResponse } from "next/server";
import { z } from "zod";
import { clientKey, rateLimited } from "@/lib/auth/rate-limit";
import { checkOtp } from "@/lib/auth/otp";
import { createJoinVerifyToken } from "@/lib/auth/join-verify";
import { isDbConfigured } from "@/lib/db/client";

export const runtime = "nodejs";

const schema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit OTP"),
});

/** Verifies the join OTP and returns a short-lived token required by POST /api/public/join. */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Enter the 6-digit OTP" },
      { status: 400 }
    );
  }
  if (!isDbConfigured()) {
    return NextResponse.json({ ok: false, error: "Service unavailable right now. Please try again later." }, { status: 503 });
  }
  if (rateLimited(`join-verify:${clientKey(req)}`, 15, 10 * 60_000)) {
    return NextResponse.json(
      { ok: false, error: "Too many attempts. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  const checked = await checkOtp(parsed.data.phone, parsed.data.code, "join-verify");
  if (!checked.ok) {
    return NextResponse.json({ ok: false, error: checked.error }, { status: 401 });
  }
  return NextResponse.json({ ok: true, verifyToken: createJoinVerifyToken(parsed.data.phone) });
}
