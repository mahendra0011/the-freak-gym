import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { StoreError } from "@/lib/os/store/core";
import { validateCoupon } from "@/lib/os/store/coupons";

/** POST /api/v1/member/store/coupon { code, amount } - preview a coupon's discount. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  const parsed = z
    .object({ code: z.string().min(1).max(24), amount: z.number().min(0) })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Enter a coupon code" }, { status: 400 });
  try {
    const res = await withTenant(user.gymId, (tx) =>
      validateCoupon(tx, user.gymId!, parsed.data.code, parsed.data.amount)
    );
    return NextResponse.json({ ok: true, code: res.code, discount: res.discount });
  } catch (e) {
    if (e instanceof StoreError) return NextResponse.json({ message: e.message }, { status: e.status });
    return NextResponse.json({ message: "Coupon could not be checked" }, { status: 500 });
  }
}
