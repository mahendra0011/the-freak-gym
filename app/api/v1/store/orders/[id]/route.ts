import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { StoreError } from "@/lib/os/store/core";
import {
  completeOrder,
  confirmMemberOrder,
  markOrderReady,
  rejectMemberOrder,
  requestOrderCorrection,
} from "@/lib/os/store/orders";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requirePermission("store.pos");
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  }
  const { id } = await params;
  try {
    const body = (await req.json()) as { action?: string; reason?: string; pickupCode?: string };
    if (body.action === "confirm") {
      const order = await confirmMemberOrder(user.gymId, user.id, id);
      return NextResponse.json({ ok: true, order });
    }
    if (body.action === "reject") {
      const order = await rejectMemberOrder(user.gymId, id, String(body.reason ?? ""));
      return NextResponse.json({ ok: true, order });
    }
    if (body.action === "request_correction") {
      const order = await requestOrderCorrection(user.gymId, id, String(body.reason ?? ""));
      return NextResponse.json({ ok: true, order });
    }
    if (body.action === "ready") {
      const order = await markOrderReady(user.gymId, id);
      return NextResponse.json({ ok: true, order });
    }
    if (body.action === "complete") {
      const order = await completeOrder(user.gymId, id, String(body.pickupCode ?? ""));
      return NextResponse.json({ ok: true, order });
    }
    return NextResponse.json({ message: "Invalid action" }, { status: 400 });
  } catch (e) {
    if (e instanceof StoreError) {
      return NextResponse.json({ message: e.message, code: e.code }, { status: e.status });
    }
    return NextResponse.json({ message: "Order update failed" }, { status: 500 });
  }
}
