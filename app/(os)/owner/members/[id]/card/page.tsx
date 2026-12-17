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
      wrap: "border-[#0a8cff]/35 bg-[#080d14] text-white shadow-[0_30px_80px_-36px_rgba(10,140,255,.55)]",
      header: "bg-gradient-to-r from-[#062442] via-[#0a3663] to-[#062442] text-white border-b border-[#0a8cff]/25",
      muted: "text-white/50",
      faint: "text-white/45",
      faint2: "text-white/60",
      border: "border-white/[0.08]",
      box: "border-white/[0.08] bg-white/[0.03]",
      photoBox: "border-[#0a8cff]/35 bg-white/[0.05]",
      initials: "text-[#7cc4ff]",
      badge: "border-emerald-400/35 bg-emerald-400/15 text-emerald-300",
    },
    classic: {
      wrap: "border-stone-300 bg-[#faf7f0] text-stone-900 shadow-[0_30px_80px_-40px_rgba(120,100,60,.45)]",
      header: "bg-gradient-to-r from-[#0b4f4a] to-[#0f6b63] text-white border-b border-emerald-900/20",
      muted: "text-stone-500",
      faint: "text-stone-500",
      faint2: "text-stone-600",
      border: "border-stone-200",
      box: "border-stone-200/80 bg-white/80",
      photoBox: "border-stone-300 bg-stone-100",
      initials: "text-stone-600",
      badge: "border-emerald-600/30 bg-emerald-500/15 text-emerald-800",
    },
    bold: {
      wrap: "border-[#0a8cff] bg-gradient-to-br from-[#0a8cff] via-[#0672d6] to-[#044e99] text-white shadow-[0_30px_80px_-30px_rgba(10,140,255,.85)]",
      header: "bg-black/20 text-white border-b border-white/15",
      muted: "text-white/75",
      faint: "text-white/70",
      faint2: "text-white/85",
      border: "border-white/20",
      box: "border-white/20 bg-black/15",
      photoBox: "border-white/40 bg-white/15",
      initials: "text-white",
      badge: "border-white/35 bg-white/20 text-white",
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
    // through were gate when scanned shortly after printing; were app QR rotates.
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
              `Hi ${member.name}, your were FREAK GYM membership card is ready. Member Code: ${member.memberCode}${current ? ` · Plan valid till ${formatDateIST(current.end)}` : ""}. We will share were card PDF shortly — please scan your app QR at were gate.`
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
              `Hi ${member.name},\n\nYour membership card is ready.\nMember Code: ${member.memberCode}${current ? `\nPlan valid till: ${formatDateIST(current.end)}` : ""}\n\nScan your member app QR at were gate for entry.\n— were FREAK GYM, Sadar Jabalpur`
            )}`}
            className="inline-flex items-center rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-white/70 transition hover:text-white"
          >
            Send via email
          </a>
        )}
      </div>

      <div className={`overflow-hidden rounded-3xl border ${theme.wrap}`}>
        {/* Top brand banner */}
        <div className={`flex items-center justify-between gap-4 px-6 py-5 ${theme.header}`}>
          <div className="flex items-center gap-3.5">
            <img
              src="/images/logo.jpg"
              alt="were Freak Gym"
              className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-white/25"
            />
            <div>
              <p className="font-display text-2xl leading-none tracking-tight uppercase">
                THE FREAK <span className="text-[#38bdf8]">GYM</span>
              </p>
              <p className="mt-1 text-[11px] font-medium text-white/75">
                Anshul Prajapati · +91 9630947917
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase">
              {member.status.replace(/_/g, " ")}
            </span>
            <IdCard className="hidden h-5 w-5 text-white/70 sm:block" />
          </div>
        </div>

        {/* Card body */}
        <div className="p-6">
          <div className="flex flex-wrap items-center gap-5">
            <div className={`relative h-24 w-24 shrink-0 overflow-hidden rounded-full border-2 ${theme.photoBox}`}>
              {member.photoUrl ? (
                <Image src={member.photoUrl} alt={member.name} fill sizes="96px" className="object-cover" unoptimized />
              ) : (
                <span className={`flex h-full items-center justify-center font-display text-3xl ${theme.initials}`}>
                  {member.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="font-display text-3xl leading-tight uppercase">{member.name}</p>
              <p className={`mt-1 text-[12px] font-medium tabular-nums ${theme.faint2}`}>
                ID: {member.memberCode}
                {member.phone ? ` · +91 ${member.phone}` : ""}
              </p>
            </div>

            {qrDataUrl && (
              <div className="shrink-0 rounded-2xl bg-white p-2.5 shadow-md ring-1 ring-black/10">
                <Image src={qrDataUrl} alt="Entry QR" width={112} height={112} unoptimized className="h-[112px] w-[112px]" />
              </div>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className={`rounded-xl border px-3.5 py-2.5 ${theme.box}`}>
              <p className={`text-[10px] font-semibold uppercase tracking-wider ${theme.muted}`}>Plan</p>
              <p className="mt-1 truncate text-[13px] font-bold">
                {current?.planName ?? "No active plan"}
              </p>
            </div>
            <div className={`rounded-xl border px-3.5 py-2.5 ${theme.box}`}>
              <p className={`text-[10px] font-semibold uppercase tracking-wider ${theme.muted}`}>Start</p>
              <p className="mt-1 text-[13px] font-bold tabular-nums">
                {current ? formatDateIST(current.start) : formatDateIST(member.joinedOn)}
              </p>
            </div>
            <div className={`rounded-xl border px-3.5 py-2.5 ${theme.box}`}>
              <p className={`text-[10px] font-semibold uppercase tracking-wider ${theme.muted}`}>Expiry</p>
              <p className="mt-1 text-[13px] font-bold tabular-nums">
                {current ? formatDateIST(current.end) : "—"}
              </p>
            </div>
          </div>

          <p className={`mt-5 border-t pt-3.5 text-[10.5px] leading-relaxed ${theme.border} ${theme.faint}`}>
            {site.address} · {site.phone} · Scan your QR at the reception gate on entry.
            This card cannot be transferred to anyone else.
          </p>
        </div>
      </div>

      <p className="mt-3 text-center text-[10px] text-white/30 print:hidden">
        Print and laminate it for a physical card. The app QR rotates every 30 seconds — prefer that at the gate.
      </p>
    </div>
  );
}
