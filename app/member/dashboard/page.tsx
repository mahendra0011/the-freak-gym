import Link from "next/link";
import { CalendarClock, CheckCircle2, IndianRupee, QrCode, UserPlus, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId, getMember } from "@/lib/os/members";
import { getMemberHome } from "@/lib/os/memberView";
import { formatINR, formatDateIST } from "@/lib/os/format";
import { todayIST } from "@/lib/os/membership";
import { cn } from "@/lib/utils";
import AppDownloadCard from "@/components/os/member/AppDownloadCard";

const CARD =
  "rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5 text-left";

export default async function MemberDashboardPage() {
  const user = await requireUser();
  const today = todayIST();

  let demo = true;
  let status = "active";
  let joinedOn = today;
  let memberCode = "FRK-0001";
  let planEnd: string | null = null;
  let daysLeft = 0;
  let visitsThisMonth = 0;
  const insideNow = 0;
  let duesTotal = 0;

  if (user.gymId && isDbConfigured()) {
    try {
      const memberId = await getMemberIdByUserId(user.gymId, user.id);
      if (memberId) {
        const member = await getMember(user.gymId, memberId).catch(() => null);
        if (member) {
          demo = false;
          status = member.status;
          joinedOn = member.joinedOn;
          memberCode = member.memberCode;
        }
        // Home aggregates are best-effort: never blank the whole dashboard for them.
        const home = await getMemberHome(user.id).catch(() => null);
        if (home) {
          planEnd = home.planEnd;
          daysLeft = home.daysLeft ?? 0;
          visitsThisMonth = home.visitsThisMonth;
          duesTotal = home.duesPending;
          status = home.status;
        }
      }
    } catch {
      // demo fallback
    }
  }

  const statusColor: Record<string, string> = {
    active: "text-[#00e676]",
    expiring_soon: "text-amber-400",
    expired: "text-[#ff8a8a]",
    frozen: "text-[#7cc4ff]",
    blocked: "text-[#ff4d4d]",
    trial: "text-amber-400",
    inactive: "text-white/40",
    cancelled: "text-white/40",
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-wider text-white/40 uppercase">
            Welcome, {user.name.split(" ")[0]}
          </p>
          <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-white">
            Your gym dashboard
          </h1>
        </div>
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#0a8cff]/30 bg-[#0a8cff]/20 text-sm font-bold text-[#0a8cff]">
          {user.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={cn(CARD, "border-[#00e676]/20")}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-[#00e676]/70 uppercase">
                Plan status
              </p>
              <p className={`text-lg font-semibold ${statusColor[status] ?? "text-white"}`}>
                {status.replace("_", " ")}
              </p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded bg-[#00e676]/10 text-[#00e676]">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          {planEnd ? (
            <p className="mt-3 text-[11px] text-white/50">
              Valid till <span className="font-mono text-white tabular-nums">{formatDateIST(planEnd)}</span>{" "}
              ({daysLeft} days left)
            </p>
          ) : (
            <p className="mt-3 text-[11px] text-white/50">No active plan.</p>
          )}
        </div>

        <div className={cn(CARD, "border-[#0a8cff]/20")}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-[#7cc4ff]/70 uppercase">
                Visits this month
              </p>
              <p className="text-lg font-semibold text-white tabular-nums">{visitsThisMonth}</p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded bg-[#7cc4ff]/10 text-[#7cc4ff]">
              <CalendarClock className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-[11px] text-white/50">
            {insideNow > 0 ? `${insideNow} inside now (gym-wide)` : "This month's check-ins"}
          </p>
        </div>

        <div className={cn(CARD, "border-[#0a8cff]/20")}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-[#7cc4ff]/70 uppercase">
                Dues pending
              </p>
              <p className="text-lg font-semibold text-white tabular-nums">{formatINR(duesTotal)}</p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded bg-[#7cc4ff]/10 text-[#7cc4ff]">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-[11px] text-white/50">
            Open the Membership page to clear dues
          </p>
        </div>

        <div className={cn(CARD, "border-[#00e676]/20")}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-[#00e676]/70 uppercase">
                Member since
              </p>
              <p className="text-lg font-semibold text-white tabular-nums">
                {formatDateIST(joinedOn)}
              </p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded bg-[#00e676]/10 text-[#00e676]">
              <UserPlus className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-[11px] text-white/50">
            Member ID: <span className="font-mono text-white tabular-nums">{memberCode}</span>
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Link
          href="/member/qr"
          className={cn(CARD, "border-[#0a8cff]/20 transition hover:border-[#0a8cff]/50")}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-[#7cc4ff]/70 uppercase">
                QR check-in
              </p>
              <p className="mt-1 text-lg font-semibold text-white">Scan at gate</p>
            </div>
            <QrCode className="h-5 w-5 text-[#0a8cff]" />
          </div>
        </Link>

        <Link
          href="/member/membership"
          className={cn(CARD, "border-[#00e676]/20 transition hover:border-[#00e676]/50")}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-[#00e676]/70 uppercase">
                Renew / Pay
              </p>
              <p className="mt-1 text-lg font-semibold text-white">Renew your plan</p>
            </div>
            <IndianRupee className="h-5 w-5 text-[#00e676]" />
          </div>
        </Link>

        <Link
          href="/member/attendance"
          className={cn(CARD, "border-white/[0.07] transition hover:border-white/[0.15]")}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-white/50 uppercase">
                Attendance history
              </p>
              <p className="mt-1 text-lg font-semibold text-white">Pichle check-ins</p>
            </div>
            <CalendarClock className="h-5 w-5 text-white/40" />
          </div>
        </Link>
      </div>

      <AppDownloadCard />

      {demo && (
        <div className={CARD}>
          <p className="text-[12px] text-white/40">
            {isDbConfigured()
              ? "Your member record was not found in this gym. Join with a gym code or get admitted at reception."
              : "Demo mode — database is not configured. Set DATABASE_URL for real data."}
          </p>
        </div>
      )}
    </div>
  );
}
