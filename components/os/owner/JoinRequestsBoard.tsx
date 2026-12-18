"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Copy, Eye, Loader2, Mail, MessageCircle, Smartphone, UserPlus, X } from "lucide-react";
import { approveJoinAction, rejectJoinAction, requestJoinCorrectionAction } from "@/app/actions/members";
import type { JoinRequestRow } from "@/lib/os/members";
import { formatDateIST } from "@/lib/os/format";

type Channel = "email" | "sms" | "whatsapp";
const CHANNELS: { key: Channel; label: string; icon: typeof Mail }[] = [
  { key: "email", label: "Email", icon: Mail },
  { key: "sms", label: "SMS", icon: Smartphone },
  { key: "whatsapp", label: "WhatsApp", icon: MessageCircle },
];
const ALL_CHANNELS: Channel[] = ["email", "sms", "whatsapp"];

export default function JoinRequestsBoard({ requests }: { requests: JoinRequestRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [previewProof, setPreviewProof] = useState<string | null>(null);
  const [channelChoice, setChannelChoice] = useState<Record<string, Channel[]>>({});
  const [approvedCreds, setApprovedCreds] = useState<{
    name: string;
    memberCode: string;
    password: string;
    channelsSent?: { email: boolean; sms: boolean; whatsapp: boolean };
  } | null>(null);

  const visible = requests.filter((r) => !hidden.has(r.memberId));

  const channelsFor = (memberId: string): Channel[] => channelChoice[memberId] ?? ALL_CHANNELS;
  const toggleChannel = (memberId: string, channel: Channel) => {
    setChannelChoice((prev) => {
      const current = prev[memberId] ?? ALL_CHANNELS;
      const next = current.includes(channel)
        ? current.filter((c) => c !== channel)
        : [...current, channel];
      return { ...prev, [memberId]: next };
    });
  };

  const act = (r: JoinRequestRow, approve: boolean) => {
    setError(null);
    let reason: string | undefined;
    if (!approve) {
      reason = window.prompt("Rejection reason (visible to applicant):") ?? undefined;
      if (!reason?.trim()) return;
    }
    const selected = channelsFor(r.memberId);
    if (approve && selected.length === 0) {
      setError("Select at least one channel (Email, SMS or WhatsApp) to send the approval message.");
      return;
    }
    setBusyId(r.memberId);
    startTransition(async () => {
      const res = approve
        ? await approveJoinAction(r.memberId, selected)
        : await rejectJoinAction(r.memberId, reason);
      setBusyId(null);
      if (res.ok) {
        setHidden((prev) => new Set(prev).add(r.memberId));
        if (approve) {
          const appRes = res as {
            password?: string;
            memberCode?: string;
            channelsSent?: { email: boolean; sms: boolean; whatsapp: boolean };
          };
          if (appRes.password) {
            setApprovedCreds({
              name: r.name,
              memberCode: appRes.memberCode ?? r.memberCode,
              password: appRes.password,
              channelsSent: appRes.channelsSent,
            });
          }
        }
        router.refresh();
      } else setError(res.error ?? "Action failed. Please try again.");
    });
  };

  const requestCorrection = (r: JoinRequestRow) => {
    const note = window.prompt("Correction note (shown to the applicant):");
    if (!note?.trim()) return;
    setError(null);
    setBusyId(r.memberId);
    startTransition(async () => {
      const res = await requestJoinCorrectionAction(r.memberId, note);
      setBusyId(null);
      if (res.ok) {
        setHidden((prev) => new Set(prev).add(r.memberId));
        router.refresh();
      } else setError(res.error ?? "Action failed. Please try again.");
    });
  };

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-[14px] font-semibold text-os-text">
        <UserPlus className="h-4 w-4 text-os-accent" />
        Membership Requests &amp; QR Joins
        {visible.length > 0 && (
          <span className="rounded-full bg-os-accent/20 px-2 py-0.5 text-[10px] font-bold text-os-accent">
            {visible.length} pending
          </span>
        )}
      </h2>

      {approvedCreds && (
        <div className="rounded-2xl border border-os-success/40 bg-os-success/10 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-os-success">
                Approved: {approvedCreds.name} ({approvedCreds.memberCode})
              </p>
              <p className="mt-1 text-os-text">
                Login password:{" "}
                <strong className="font-mono text-sm tracking-widest text-os-success">
                  {approvedCreds.password}
                </strong>
              </p>
              {approvedCreds.channelsSent && (
                <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-os-muted">
                  {CHANNELS.map(({ key, label }) => (
                    <span
                      key={key}
                      className={
                        approvedCreds.channelsSent?.[key]
                          ? "font-semibold text-os-success"
                          : "text-os-muted"
                      }
                    >
                      {label}: {approvedCreds.channelsSent?.[key] ? "Sent" : "Not sent"}
                    </span>
                  ))}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(approvedCreds.password)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-os-success/40 px-2.5 text-[11px] font-semibold text-os-success"
              >
                <Copy className="h-3 w-3" /> Copy password
              </button>
              <button
                type="button"
                onClick={() => setApprovedCreds(null)}
                className="rounded-lg px-2 py-1 text-[11px] text-os-muted hover:text-os-text"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-os-danger/30 bg-os-danger/10 px-3 py-2 text-xs text-os-danger">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-os-line p-6 text-center">
          <p className="text-[12.5px] text-os-muted">
            No pending membership requests. New QR / gym-code signups will appear here.
          </p>
        </div>
      ) : (
        visible.map((r) => {
          const busy = busyId === r.memberId && pending;
          const amountMismatch =
            r.totalAmount && r.paidAmount && Number(r.paidAmount) < Number(r.totalAmount);
          const selected = channelsFor(r.memberId);
          return (
            <div
              key={r.memberId}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-os-line bg-os-surface p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-os-text">{r.name}</p>
                  <span className="rounded bg-os-inset px-1.5 py-0.5 font-mono text-[10px] text-os-accent">
                    {r.appNo}
                  </span>
                  {r.qrSource && (
                    <span className="rounded bg-os-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-os-accent">
                      {r.qrSource}
                    </span>
                  )}
                </div>
                <p className="truncate text-[11.5px] text-os-muted">
                  {r.phone ? `+91 ${r.phone}` : "No phone"}
                  {r.email ? ` · ${r.email}` : ""} · Submitted {formatDateIST(r.joinedOn)}
                </p>
                {(r.planName || r.utr || r.paidAmount) && (
                  <p className="text-[11.5px] text-os-secondary">
                    {r.planName ? `Plan: ${r.planName}` : ""}
                    {r.paidAmount ? ` · Paid: ₹${r.paidAmount}` : ""}
                    {r.totalAmount ? ` · Payable: ₹${r.totalAmount}` : ""}
                    {r.utr ? ` · UTR: ${r.utr}` : ""}
                    {r.paymentApp ? ` (${r.paymentApp})` : ""}
                  </p>
                )}
                {(r.goal || r.startDate || r.bloodGroup || r.timing || r.dob || r.gender) && (
                  <p className="text-[11px] text-os-muted">
                    {[
                      r.goal ? `Goal: ${r.goal}` : "",
                      r.startDate ? `Start: ${formatDateIST(r.startDate)}` : "",
                      r.bloodGroup ? `Blood: ${r.bloodGroup}` : "",
                      r.timing ? `Timing: ${r.timing}` : "",
                      r.dob ? `DOB: ${r.dob}` : "",
                      r.gender ? `Gender: ${r.gender}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                {(r.address || r.emergencyName || r.medicalNotes) && (
                  <p className="text-[11px] text-os-muted">
                    {[
                      r.address ? `Addr: ${r.address}` : "",
                      r.emergencyName ? `Emergency: ${r.emergencyName}${r.emergencyPhone ? ` (${r.emergencyPhone})` : ""}` : "",
                      r.medicalNotes ? `Medical: ${r.medicalNotes}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                {amountMismatch && (
                  <p className="text-[11px] font-medium text-os-warning">
                    Note: Paid ₹{r.paidAmount} vs Payable ₹{r.totalAmount} (remaining will be recorded as pending due)
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wide text-os-muted">
                    Send approval on:
                  </span>
                  {CHANNELS.map(({ key, label, icon: Icon }) => {
                    const on = selected.includes(key);
                    const available = key === "email" ? Boolean(r.email) : Boolean(r.phone);
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={busy || !available}
                        onClick={() => toggleChannel(r.memberId, key)}
                        title={available ? `Toggle ${label}` : `No ${label === "email" ? "email address" : "phone number"} on file`}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          on
                            ? "border-os-success/50 bg-os-success/10 text-os-success"
                            : "border-os-line text-os-muted hover:text-os-text"
                        }`}
                      >
                        <Icon className="h-3 w-3" /> {label}
                        {on ? <Check className="h-3 w-3" /> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {r.proofUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewProof(r.proofUrl)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-os-line px-2.5 text-[11px] font-medium text-os-text hover:border-os-accent/50"
                  >
                    <Eye className="h-3 w-3" /> Receipt
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => requestCorrection(r)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-os-warning/40 px-3 text-[11px] font-semibold text-os-warning disabled:opacity-50"
                >
                  <AlertCircle className="h-3 w-3" /> Correction
                </button>
                <button
                  type="button"
                  disabled={busy || selected.length === 0}
                  onClick={() => act(r, true)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-os-success px-3 text-[11px] font-semibold text-[#031018] disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                  Approve
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act(r, false)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-os-danger/40 px-3 text-[11px] font-semibold text-os-danger disabled:opacity-50"
                >
                  <X className="h-3 w-3" /> Reject
                </button>
              </div>
            </div>
          );
        })
      )}

      {previewProof && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewProof(null)}
        >
          <div className="max-h-[85vh] max-w-lg overflow-auto rounded-2xl border border-os-line bg-os-surface p-3" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold text-os-text">Payment Proof</p>
              <button type="button" onClick={() => setPreviewProof(null)} className="text-xs text-os-muted hover:text-os-text">
                Close
              </button>
            </div>
            {(() => {
              const isPdf =
                previewProof.startsWith("data:application/pdf") ||
                previewProof.includes("/raw/upload/") ||
                /\.pdf(\?|$)/i.test(previewProof);
              return isPdf ? (
                <iframe src={previewProof} title="Payment receipt PDF" className="h-[72vh] w-full rounded-lg" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewProof} alt="Payment receipt" className="max-h-[72vh] w-full rounded-lg object-contain" />
              );
            })()}
          </div>
        </div>
      )}
    </section>
  );
}
