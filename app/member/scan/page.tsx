import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import GateScanner from "@/components/os/member/GateScanner";

export const metadata: Metadata = { title: "Scan Gate QR" };

export default async function MemberScanPage() {
  await requireUser();

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div>
        <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-white">Scan Gate QR</h2>
        <p className="mt-1 text-[12px] leading-relaxed text-white/45">
          Scan the QR shown at the gym gate, enter the PIN below it, and you are checked
          in. The QR changes every minute and works only inside the gym — screenshots
          sent from home will not work.
        </p>
      </div>
      <GateScanner />
    </div>
  );
}
