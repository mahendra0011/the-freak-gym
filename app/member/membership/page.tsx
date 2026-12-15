import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckCircle2, FileText, Receipt, RefreshCw } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId, getMember } from "@/lib/os/members";
import { getMemberHome } from "@/lib/os/memberView";
import {
  getMemberPayableInvoice,
  listMemberPayments,
  type MemberPaymentRow,
  type PayableInvoice,
} from "@/lib/os/billing";
import { getRazorpayKeyId } from "@/lib/os/razorpay";
import { formatDateIST, formatINR } from "@/lib/os/format";
import { todayIST, daysBetween } from "@/lib/os/membership";
import MemberPayButton from "@/components/os/member/MemberPayButton";
import MemberRenewPanel, { type RenewPlanOption } from "@/components/os/member/MemberRenewPanel";
import { listPlans } from "@/lib/os/members";
import { cn } from "@/lib/utils";

const CARD =
  "rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5 text-left";

export default async function MembershipPage() {
  const user = await requireUser();
  const today = todayIST();
  const onlineEnabled = getRazorpayKeyId() !== null;

  let demo = true;
  let memberCode = "—";
  let joinedOn = today;
  let status = "active";
  let planEnd: string | null = null;
  let daysLeft = 0;
  let duesPending = 0;
  let payable: PayableInvoice | null = null;
  let renewPlans: RenewPlanOption[] = [];
  let recentPayments: MemberPaymentRow[] = [];

  if (user.gymId && isDbConfigured()) {
    // Live gym: demo stays off even if a query fails — honest empty state.
    demo = false;
    try {
      const memberId = await getMemberIdByUserId(user.gymId, user.id);
      if (memberId) {
        const [member, home, due, plans, pays] = await Promise.all([
          getMember(user.gymId, memberId),
          getMemberHome(user.id),
          getMemberPayableInvoice(user.gymId, memberId),
          listPlans(user.gymId).catch(() => []),
          listMemberPayments(user.gymId, memberId, 10).catch(() => []),
        ]);
        recentPayments = pays;
        renewPlans = plans.map((p) => ({
          id: p.id,
          name: p.name,
          priceLabel: formatINR(
            Math.round((Number(p.price) + Number(p.joiningFee)) * (1 + Number(p.gstPercent) / 100) * 100) / 100
          ),
          durationLabel: `${p.durationDays} days`,
        }));
        if (member) {
          demo = false;
          memberCode = member.memberCode;
          joinedOn = member.joinedOn;
          status = member.status;
        }
        if (home) {
          planEnd = home.planEnd;
          daysLeft = home.daysLeft ?? 0;
          duesPending = home.duesPending;
          status = home.status;
        }
        payable = due;
      }
    } catch {
      // keep honest empty state; a DB error must never show demo values
    }
  }

  const isExpiring = planEnd != null && daysLeft <= 7 && daysLeft >= 0;
  const isExpired = planEnd != null && daysLeft < 0;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-white">
          My Membership
        </h2>
        <Link
          href="/member/membership"
          className="inline-flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] text-[#7cc4ff] transition hover:bg-white/[0.08]"
        >
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
        </Link>
      </div>

      <div
        className={cn(
          CARD,
          "p-4",
          isExpired
            ? "border-[#ff4d4d]/30 bg-[#ff4d4d]/10"
            : isExpiring
              ? "border-amber-400/30 bg-amber-400/10"
              : "border-[#00e676]/30 bg-[#00e676]/10"
        )}
      >
        <div className="flex items-center gap-3">
          {isExpired ? (
            <AlertTriangle className="h-5 w-5 text-[#ff8a8a]" />
          ) : isExpiring ? (
            <CalendarClock className="h-5 w-5 text-amber-400" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-[#00e676]" />
          )}
          <div>
            <p
              className={cn(
                "font-semibold",
                isExpired ? "text-[#ff8a8a]" : isExpiring ? "text-amber-400" : "text-[#00e676]"
              )}
            >
              {isExpired ? "Plan expired" : isExpiring ? "Expiring soon" : "Active"}
            </p>
            <p className="text-[11px] text-white/50">
              {isExpired
                ? "Please renew your plan to continue gym access."
                : isExpiring
                  ? `Your plan expires in ${daysLeft} days. Please renew.`
                  : `Member since ${formatDateIST(joinedOn)}`}
            </p>
          </div>
        </div>
      </div>

      <div className={CARD}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[12px] font-bold tracking-wider text-white/50 uppercase">
            Current plan
          </h3>
          <span className="rounded border border-white/[0.10] bg-white/[0.05] px-2 py-0.5 text-[10px] font-bold text-white/60">
            {status}
          </span>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-white/50">Member ID</span>
            <span className="font-mono text-white tabular-nums">{memberCode}</span>
          </div>
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-white/50">Plan valid till</span>
            <span className={`tabular-nums ${daysLeft <= 7 && planEnd ? "font-semibold text-amber-400" : "text-white/70"}`}>
              {planEnd ? formatDateIST(planEnd) : "N/A"}
            </span>
          </div>
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-white/50">Days remaining</span>
            <span className="font-mono text-white tabular-nums">
              {planEnd ? `${Math.max(0, daysLeft)} days` : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-white/50">Progress</span>
            <span className="font-mono text-white tabular-nums">
              {planEnd ? `${Math.min(100, Math.max(0, Math.round((1 - Math.max(0, daysLeft) / Math.max(1, daysBetween(joinedOn, planEnd))) * 100)))}%` : "—"}
            </span>
          </div>
        </div>
      </div>

      <div className={CARD}>
        <h3 className="mb-4 text-[12px] font-bold tracking-wider text-white/50 uppercase">
          Renew / Pay dues
        </h3>
        {isExpired || isExpiring || duesPending > 0 ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-4">
              <p className="text-[12px] text-white/60">
                {duesPending > 0
                  ? `Pending dues: ${formatINR(duesPending)}. Pay online below, or at reception.`
                  : "Your plan has expired or is about to expire. Renew online below, or pay at reception."}
              </p>
            </div>
            {payable ? (
              onlineEnabled ? (
                <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-4">
                  <div className="mb-3 flex items-center justify-between text-[12px]">
                    <span className="text-white/50">Invoice {payable.invoiceNo}</span>
                    <span className="font-semibold text-white tabular-nums">
                      {formatINR(payable.remaining)}
                    </span>
                  </div>
                  <MemberPayButton
                    amountLabel={formatINR(payable.remaining)}
                    memberName={user.name}
                    memberPhone={user.phone}
                    memberEmail={user.email}
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-white/[0.12] bg-white/[0.02] p-4">
                  <p className="text-[12px] text-white/50">
                    Invoice {payable.invoiceNo} · {formatINR(payable.remaining)} pending.
                    Online payment is being enabled — please pay at reception for now.
                  </p>
                </div>
              )
            ) : (
              <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-4">
                <MemberRenewPanel plans={renewPlans} />
              </div>
            )}
            <Link
              href="/member/qr"
              className="flex w-full items-center justify-center rounded-lg border border-[#0a8cff]/30 bg-[#0a8cff]/10 py-3 text-center text-sm font-semibold text-[#0a8cff] transition hover:bg-[#0a8cff]/20"
            >
              <CalendarClock className="mr-2 h-4 w-4" /> Show your QR on the gate screen
            </Link>
          </div>
        ) : (
          <div className="py-8 text-center">
            <p className="text-[12px] text-white/40">
              No urgent dues. Your plan is active.
            </p>
          </div>
        )}
      </div>

      <div className={CARD}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[12px] font-bold tracking-wider text-white/50 uppercase">
            Payment Receipts &amp; Invoices
          </h3>
          <Link
            href="/member/history"
            className="text-[11px] font-semibold text-[#7cc4ff] hover:underline"
          >
            Full history →
          </Link>
        </div>
        {recentPayments.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-white/40">
            No payments recorded yet. Receipts and GST invoices appear here after payment.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {recentPayments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="text-[13px] font-semibold text-white">
                    {formatINR(Number(p.amount))}
                  </p>
                  <p className="font-mono text-[11px] text-white/50">
                    {p.invoiceNo ?? p.id.slice(0, 8).toUpperCase()} ·{" "}
                    {formatDateIST(String(p.paidAt).slice(0, 10))} · {p.mode.toUpperCase()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/v1/payments/${p.id}/receipt`}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-400 transition hover:bg-emerald-500/20"
                  >
                    <Receipt className="h-3.5 w-3.5" /> Receipt
                  </a>
                  {p.invoiceId && (
                    <a
                      href={`/api/v1/invoices/${p.invoiceId}/pdf`}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-[#7cc4ff] transition hover:bg-white/[0.08]"
                    >
                      <FileText className="h-3.5 w-3.5" /> Invoice
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {demo && (
        <div className={CARD}>
          <p className="text-[12px] text-white/40">
            Demo mode — real subscription data will appear once DATABASE_URL is configured.
          </p>
        </div>
      )}
    </div>
  );
}
