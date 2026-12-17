import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { StoreError } from "@/lib/os/store/core";
import { listWishlistIds, toggleWishlist } from "@/lib/os/store/member-extras";

/** GET /api/v1/member/store/wishlist - product ids · POST { productId } toggle */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ items: [] });
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return NextResponse.json({ items: [] });
  return NextResponse.json({ items: await listWishlistIds(user.gymId, memberId) });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  const parsed = z.object({ productId: z.string().uuid() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Product required" }, { status: 400 });
  try {
    const memberId = await getMemberIdByUserId(user.gymId, user.id);
    if (!memberId) return NextResponse.json({ message: "Member profile not found" }, { status: 404 });
    return NextResponse.json({ ok: true, ...(await toggleWishlist(user.gymId, memberId, parsed.data.productId)) });
  } catch (e) {
    if (e instanceof StoreError) return NextResponse.json({ message: e.message }, { status: e.status });
    return NextResponse.json({ message: "Wishlist could not be updated" }, { status: 500 });
  }
}
