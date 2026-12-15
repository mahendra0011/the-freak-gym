import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import QRCode from "qrcode";
import { ArrowLeft, IdCard } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMember } from "@/lib/os/members";
import { getGymSettings } from "@/lib/os/settings";
import { createQrToken } from "@/lib/os/qr";
import { formatDateIST } from "@/lib/os/format";
import PrintButton from "@/components/os/billing/PrintButton";
import { site } from "@/data/site";

export const metadata: Metadata = { title: "Membership Card" };

export default async function MemberCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ design?: string }>;
}) {
  const user = await requirePermission("members.view");
  const { id } = await params;
  const { design: designParam } = await searchParams;
  const design = designParam === "classic" || designParam === "bold" ? designParam : "modern";

  const theme = {
    modern: {
      wrap: "border-[#0a8cff]/30 bg-gradient-to-br from-[#0a0e13] via-[#081018] to-[#0a0e13] text-white shadow-[0_30px_80px_-40px_rgba(10,140,255,.5)]",
      muted: "text-white/40",
      faint: "text-white/35",
      faint2: "text-white/45",
      border: "border-white/[0.08]",
      photoBox: "border-white/15 bg-white/[0.04]",
      initials: "text-white/50",
    },
    classic: {
      wrap: "border-stone-300 bg-[#faf7f0] text-stone-900 shadow-[0_30px_80px_-40px_rgba(120,100,60,.55)]",
      muted: "text-stone-500",
      faint: "text-stone-400",
      faint2: "text-stone-500",
      border: "border-stone-200",
      photoBox: "border-stone-200 bg-stone-100",
      initials: "text-stone-400",
    },
    bold: {
      wrap: "border-[#0a8cff] bg-[#0a8cff] text-[#031018] shadow-[0_30px_80px_-30px_rgba(10,140,255,.85)]",
      muted: "text-[#031018]/70",
      faint: "text-[#031018]/55",
      faint2: "text-[#031018]/70",
      border: "border-[#031018]/15",
      photoBox: "border-[#031018]/25 bg-white/20",
      initials: "text-[#031018]/60",
    },
  }[design];

  if (!user.gymId || !isDbConfigured()) notFound();

  const member = await getMember(user.gymId, id).catch(() => null);
  if (!member) notFound();

  const current =
    member.subscriptions.find((s) => s.status === "active") ??
    member.subscriptions[0] ??
    null;

  let qrDataUrl: string | null = null;
  try {
    // Static fallback token: memberId.gymId.window signature still verifies
    // through the gate when scanned shortly after printing; the app QR rotates.
    const gymSettings = await getGymSettings(user.gymId).catch(() => null);
    const token = createQrToken(member.id, user.gymId, gymSettings?.attendanceConfig.qr.expirySeconds ?? 30);
    qrDataUrl = await QRCode.toDataURL(token, { margin: 1, width: 320 });
  } catch {
    qrDataUrl = null;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <style>{`@media print { aside, header, nav { display: none !important; } }`}</style>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/owner/members/${member.id}`} className="inline-flex items-center gap-1 text-[11px] text-white/40 transition hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Member profile
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["modern", "Modern"],
              ["classic", "Classic"],
              ["bold", "Bold"],
            ] as const
          ).map(([d, label]) => (
            <Link
              key={d}
              href={`/owner/members/${member.id}/card?design=${d}`}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                design === d
                  ? "border-[#0a8cff]/50 bg-[#0a8cff]/15 text-[#7cc4ff]"
                  : "border-white/10 text-white/50 hover:text-white"
              }`}
            >
              {label}
            </Link>
          ))}
          <a
            href={`/api/v1/members/${member.id}/card-pdf`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#0a8cff]/30 bg-[#0a8cff]/10 px-3.5 py-2 text-[11px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/20"
          >
            Download PDF card
          </a>
          <PrintButton />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        {member.phone && (
          <a
            href={`https://wa.me/91${member.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(
              `Hi ${member.name}, your THE FREAK GYM membership card is ready. Member Code: ${member.memberCode}${current ? ` · Plan valid till ${formatDateIST(current.end)}` : ""}. We will share the card PDF shortly — please scan your app QR at the gate.`
            )}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-400/20"
          >
            Send via WhatsApp
          </a>
        )}
        {member.email && (
          <a
            href={`mailto:${member.email}?subject=${encodeURIComponent(`THE FREAK GYM Membership Card — ${member.memberCode}`)}&body=${encodeURIComponent(
              `Hi ${member.name},\n\nYour membership card is ready.\nMember Code: ${member.memberCode}${current ? `\nPlan valid till: ${formatDateIST(current.end)}` : ""}\n\nScan your member app QR at the gate for entry.\n— THE FREAK GYM, Sadar Jabalpur`
            )}`}
            className="inline-flex items-center rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-white/70 transition hover:text-white"
          >
            Send via email
          </a>
        )}
      </div>

      <div className={`overflow-hidden rounded-2xl border p-6 ${theme.wrap}`}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/images/logo.jpg"
              alt="The Freak Gym"
              className="h-10 w-10 rounded-full object-cover ring-1 ring-white/20"
            />
            <div>
              <p className="font-display text-xl leading-none uppercase">
                THE FREAK <span className="text-[#0a8cff]">GYM</span>
              </p>
              <p className="mt-1 text-[10px] tracking-wide text-white/40 uppercase">
                Membership Card · Sadar, Jabalpur
              </p>
            </div>
          </div>
          <IdCard className="h-6 w-6 text-[#0a8cff]/60" />
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-5">
          <div className={`relative h-28 w-28 shrink-0 overflow-hidden rounded-xl border ${theme.photoBox}`}>
            {member.photoUrl ? (
              <Image src={member.photoUrl} alt={member.name} fill sizes="112px" className="object-cover" unoptimized />
            ) : (
              <span className={`flex h-full items-center justify-center font-display text-3xl ${theme.initials}`}>
                {member.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="font-display text-3xl uppercase">{member.name}</p>
            <p className={`mt-1 text-[12px] tabular-nums ${theme.faint2}`}>
              {member.memberCode}
              {member.phone ? ` · +91 ${member.phone}` : ""}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[12px]">
              <p className={theme.muted}>
                Status <span className="ml-1 font-semibold capitalize">{member.status}</span>
              </p>
              <p className={theme.muted}>
                Joined <span className="ml-1 font-semibold tabular-nums">{formatDateIST(member.joinedOn)}</span>
              </p>
              {current && (
                <>
                  <p className={theme.muted}>
                    Plan valid till{" "}
                    <span className="ml-1 font-semibold tabular-nums">{formatDateIST(current.end)}</span>
                  </p>
                  <p className={theme.muted}>
                    Status <span className="ml-1 font-semibold capitalize">{current.status}</span>
                  </p>
                </>
              )}
            </div>
          </div>

          {qrDataUrl && (
            <div className="shrink-0 rounded-xl bg-white p-2.5">
              <Image src={qrDataUrl} alt="Entry QR" width={120} height={120} unoptimized className="h-[120px] w-[120px]" />
            </div>
          )}
        </div>

        <p className={`mt-5 border-t pt-3 text-[10px] leading-relaxed ${theme.border} ${theme.faint}`}>
          {site.address} · {site.phone} · Scan your QR at the reception gate on entry.
          This card cannot be transferred to anyone else.
        </p>
      </div>

      <p className="mt-3 text-center text-[10px] text-white/30 print:hidden">
        Print and laminate it for a physical card. The app QR rotates every 30 seconds — prefer that at the gate.
      </p>
    </div>
  );
}
