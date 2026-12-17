import Link from "next/link";
import Image from "next/image";
import { AlertTriangle, QrCode, RefreshCw, Smartphone } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId, getMember } from "@/lib/os/members";
import { getMemberHome } from "@/lib/os/memberView";
import { createQrToken, qrWindow } from "@/lib/os/qr";
import { QrCountdown, QrWindowRefresh } from "@/components/os/member/QrLive";
import { getGymSettings } from "@/lib/os/settings";
import { evaluateGeoFence, parseLatLng } from "@/lib/os/geo";
import GeoLocator from "@/components/os/member/GeoLocator";
import { formatDateIST } from "@/lib/os/format";
import { todayIST, daysBetween } from "@/lib/os/membership";
import QRCode from "qrcode";

const CARD =
  "rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5 text-left";

export default async function QrPage({
  searchParams,
}: {
  searchParams: Promise<{ lat?: string | string[]; lng?: string | string[] }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const devicePoint = parseLatLng(sp.lat, sp.lng);

  let demo = true;
  let memberCode = "—";
  let status = "active";
  let planEnd: string | null = null;
  let daysLeft = 0;
  let memberId: string | null = null;
  let qrData = "";

  if (user.gymId && isDbConfigured()) {
    // Live gym: demo stays off even if a query fails — no fake FRK-0001 / demo QR.
    demo = false;
    try {
      memberId = await getMemberIdByUserId(user.gymId, user.id);
      if (memberId) {
        const [member, home] = await Promise.all([
          getMember(user.gymId, memberId),
          getMemberHome(user.id),
        ]);
        demo = false;
        if (member) {
          memberCode = member.memberCode;
          status = member.status;
        }
        if (home) {
          planEnd = home.planEnd;
          daysLeft = home.daysLeft ?? 0;
          status = home.status;
        } else if (member) {
          const activeSub = member.subscriptions.find(
            (s) => s.status === "active" || s.status === "frozen"
          );
          if (activeSub) {
            planEnd = activeSub.end;
            daysLeft = daysBetween(todayIST(), activeSub.end);
          }
        }
      }
    } catch {
      // keep honest empty state; a DB error must never show demo values
    }
  }

  // Geo-fence: if the owner saved the gym location, the QR token is only
  // rendered when this device reports being inside the gym radius — so a
  // member at home can no longer mint a QR and pass the token to the gate.
  let geoLocating = false;
  let geoBlocked = false;
  let qrDisabled = false;
  let qrExpiry = 30;
  let geoDistanceM: number | null = null;
  let geoRadiusM = 250;
  if (!demo && user.gymId && isDbConfigured()) {
    try {
      const settings = await getGymSettings(user.gymId);
      if (settings) {
        qrDisabled = !settings.attendance.qr;
        qrExpiry = settings.attendanceConfig.qr.expirySeconds;
        const fence = evaluateGeoFence(devicePoint, settings);
        if (fence.configured && settings.attendance.geoFence) {
          geoRadiusM = fence.radiusM;
          if (!devicePoint) geoLocating = true;
          else if (!fence.inside) {
            geoBlocked = true;
            geoDistanceM = fence.distanceM;
          }
        }
      }
    } catch {
      // settings unreadable — do not mint a token for a member we could not load either
      if (!memberId) geoLocating = true;
    }
  }

  // Dynamic QR: same signed 30s token the gate screen verifies (A1).
  const windowStart = qrWindow(Math.floor(Date.now() / 1000), qrExpiry) * qrExpiry;
  if (memberId && user.gymId && !demo && !geoLocating && !geoBlocked && !qrDisabled) {
    try {
      const token = createQrToken(memberId, user.gymId, qrExpiry);
      qrData = await QRCode.toDataURL(token, { width: 280, margin: 2 });
    } catch {
      qrData = "";
    }
  } else if (demo) {
    // No-DB preview only. A live member without a record gets no QR at all.
    try {
      qrData = await QRCode.toDataURL(`demo:${user.id}:${windowStart}`, {
        width: 280,
        margin: 2,
      });
    } catch {
      qrData = "";
    }
  }

  const canCheckIn =
    status === "active" || status === "trial" || status === "frozen";

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-white">
          QR Check-in
        </h2>
        <Link
          href="/member/qr"
          className="inline-flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] text-[#7cc4ff] transition hover:bg-white/[0.08]"
        >
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
        </Link>
      </div>

      <div className={`${CARD} p-6 text-center`}>
        <div className="mb-3 flex items-center justify-center gap-2">
          <span
            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
              qrDisabled || geoLocating || geoBlocked
                ? "border border-amber-400/40 bg-amber-400/20 text-amber-400"
                : canCheckIn
                  ? "border border-[#00e676]/40 bg-[#00e676]/20 text-[#00e676]"
                  : "border border-[#ff4d4d]/40 bg-[#ff4d4d]/20 text-[#ff8a8a]"
            }`}
          >
            {qrDisabled
              ? "QR check-in off"
              : geoLocating
                ? "Location required"
                : geoBlocked
                ? "Not at the gym"
                : canCheckIn
                  ? "Entry allowed"
                  : "Entry blocked"}
          </span>
          <span className="text-[11px] text-white/40">
            Window resets every {qrExpiry}s
          </span>
        </div>

        <div className="relative inline-block">
          {qrDisabled ? (
            <div className="mx-auto flex max-w-[280px] flex-col items-center gap-2 py-6 text-center">
              <QrCode className="h-10 w-10 text-white/25" />
              <p className="text-[12px] leading-relaxed text-white/60">
                QR check-in is turned off by the gym. Please ask reception to check you in
                manually at the counter.
              </p>
            </div>
          ) : geoLocating ? (
            <GeoLocator />
          ) : geoBlocked ? (
            <div className="mx-auto flex max-w-[280px] flex-col items-center gap-2 py-6 text-center">
              <AlertTriangle className="h-10 w-10 text-amber-400" />
              <p className="text-[12px] leading-relaxed text-white/60">
                Attendance QR is only available at the gym premises
                {geoDistanceM != null && geoDistanceM >= 0
                  ? ` — you are about ${geoDistanceM >= 1000 ? `${(geoDistanceM / 1000).toFixed(1)} km` : `${geoDistanceM} m`} away.`
                  : "."}{" "}
                Please come to the gym and refresh (allowed radius: {geoRadiusM} m).
              </p>
              <Link
                href="/member/qr"
                className="mt-1 inline-flex h-9 items-center rounded-lg border border-[#0a8cff]/40 bg-[#0a8cff]/10 px-4 text-[12px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/20"
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Check my location again
              </Link>
            </div>
          ) : qrData ? (
            <Image
              src={qrData}
              alt="QR code"
              width={280}
              height={280}
              unoptimized
              className="rounded-lg border border-white/[0.10]"
            />
          ) : (
            <div className="flex h-56 w-56 items-center justify-center rounded-lg border border-white/[0.10] bg-[#0a0e13]">
              <QrCode className="h-12 w-12 text-white/30" />
            </div>
          )}
          {!qrDisabled && !geoLocating && !geoBlocked && qrData && (
            <>
              <QrCountdown expirySeconds={qrExpiry} />
              <QrWindowRefresh expirySeconds={qrExpiry} />
            </>
          )}
        </div>

        <div className="mt-5 space-y-2">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-white/50">Member ID</span>
            <span className="font-mono text-white tabular-nums">{memberCode}</span>
          </div>
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-white/50">Name</span>
            <span className="text-white">{user.name}</span>
          </div>
          {planEnd ? (
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-white/50">Plan valid till</span>
              <span className={`tabular-nums ${daysLeft <= 7 ? "text-amber-400" : "text-white/70"}`}>
                {formatDateIST(planEnd)} ({daysLeft >= 0 ? `${daysLeft} days left` : "Expired"})
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-white/50">Plan</span>
              <span className="text-white/50">Not found</span>
            </div>
          )}
        </div>

        {!canCheckIn && (
          <div className="mt-4 flex items-center gap-2 text-sm text-[#ff8a8a]">
            <AlertTriangle className="h-4 w-4" />
            <span>Entry blocked — please clear dues or renew your plan.</span>
          </div>
        )}
      </div>

      <div className={`${CARD} border-[#0a8cff]/20`}>
        <div className="flex items-center gap-3 text-[12px]">
          <Smartphone className="h-4 w-4 text-[#0a8cff]" />
          <div>
            <p className="font-medium text-white">Ask reception to scan</p>
            <p className="text-[11px] text-white/40">Show this QR on the gate screen</p>
          </div>
        </div>
      </div>

      {demo && (
        <div className={CARD}>
          <p className="text-[12px] text-white/40">
            Demo mode — the real QR token verifies at the gate once DATABASE_URL is configured.
          </p>
        </div>
      )}
    </div>
  );
}
