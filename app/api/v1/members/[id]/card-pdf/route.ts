import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMember, listPlans } from "@/lib/os/members";
import { getGymSettings } from "@/lib/os/settings";
import { buildMembershipCardPdf } from "@/lib/os/pdf";
import { formatDateIST } from "@/lib/os/format";

/** GET — download membership card as PDF (M8). Staff/owner only. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || user.role === "member") {
    return NextResponse.json({ code: "UNAUTHORIZED", message: "Login required" }, { status: 401 });
  }
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }

  const { id } = await params;
  const [member, gym, plans] = await Promise.all([
    getMember(user.gymId, id),
    getGymSettings(user.gymId),
    listPlans(user.gymId),
  ]);
  if (!member) {
    return NextResponse.json({ code: "NOT_FOUND", message: "Member not found" }, { status: 404 });
  }

  const current =
    member.subscriptions.find((s) => s.status === "active") ?? member.subscriptions[0] ?? null;
  const planName = current
    ? (plans.find((p) => p.id === current.planId)?.name ?? "Membership")
    : "No active plan";

  const doc = buildMembershipCardPdf({
    memberCode: member.memberCode,
    memberName: member.name,
    planName,
    validTill: current ? formatDateIST(current.end) : "—",
    gymName: gym?.name ?? "THE FREAK GYM",
  });

  const buffer = await renderToBuffer(doc);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="card-${member.memberCode}.pdf"`,
    },
  });
}
