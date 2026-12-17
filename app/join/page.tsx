import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { gyms } from "@/lib/db/schema";
import { getPublicPlans } from "@/lib/os/public-plans";
import QrOnboardingClient from "@/components/join/QrOnboardingClient";

export const metadata: Metadata = {
  title: "Join Membership or Enquiry · THE FREAK GYM",
  description: "Scan Gym QR to apply for membership, pay via UPI, or submit an enquiry.",
};

export default async function PublicJoinPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = (await searchParams) ?? {};
  const rawMode = Array.isArray(sp.mode) ? sp.mode[0] : sp.mode;
  const rawSrc = Array.isArray(sp.src) ? sp.src[0] : sp.src;
  const rawBranch = Array.isArray(sp.branch) ? sp.branch[0] : sp.branch;
  const initialMode = rawMode === "enquiry" ? "enquiry" : rawMode === "join" ? "join" : "landing";

  const { plans } = await getPublicPlans();

  let gymName = "THE FREAK GYM";
  let gymAddress = "3rd Floor above Woodland Showroom, Sadar, Jabalpur";
  let upiId = process.env.GYM_UPI_ID?.trim() || "anshulprajapati581@uboi";
  let upiQrUrl = "/images/gym-upi-qr.jpg";
  const db = getDb();
  if (db) {
    try {
      const [g] = await db
        .select({ name: gyms.name, address: gyms.address, brandingJson: gyms.brandingJson })
        .from(gyms)
        .orderBy(asc(gyms.createdAt))
        .limit(1);
      if (g) {
        gymName = g.name || gymName;
        if (g.address?.trim()) gymAddress = g.address.trim();
        const bj = g.brandingJson as Record<string, unknown> | null;
        if (bj && typeof bj.upiId === "string" && bj.upiId.trim()) {
          upiId = bj.upiId.trim();
        }
        if (bj && typeof bj.upiQrUrl === "string" && bj.upiQrUrl.trim()) {
          upiQrUrl = bj.upiQrUrl.trim();
        }
      }
    } catch {
      // use fallback
    }
  }

  return (
    <QrOnboardingClient
      initialMode={initialMode}
      qrSource={rawSrc || (rawBranch ? `qr-${rawBranch}` : "qr")}
      gymName={gymName}
      gymAddress={gymAddress}
      upiId={upiId}
      upiQrUrl={upiQrUrl}
      plans={plans.map((p) => ({
        id: p.id,
        name: p.name,
        durationMonths: p.durationMonths,
        price: p.gymOnlyPrice,
        joiningFee: p.joiningFee,
        gstPercent: p.gstPercent,
        features: p.features,
      }))}
    />
  );
}
