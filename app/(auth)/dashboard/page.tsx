import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  CreditCard,
  Dumbbell,
  Flame,
  IndianRupee,
  LogOut,
  Medal,
  QrCode,
  TrendingUp,
} from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { logout } from "@/app/actions/auth";
import { getMemberHome } from "@/lib/os/memberView";
import { formatDateIST, formatINR, formatTimeIST } from "@/lib/os/format";
import { cn } from "@/lib/utils";
import QRCode from "qrcode";
import { createQrToken } from "@/lib/os/qr";
import { isDbConfigured } from "@/lib/db/client";
import { listClasses, type ClassRow } from "@/lib/os/classes";
import QrCard from "@/components/os/member/QrCard";
import MemberClasses from "@/components/os/member/MemberClasses";
import MemberShell from "@/components/os/member/MemberShell";
import StatCard from "@/components/os/StatCard";
import MemberCoaching from "@/components/os/member/MemberCoaching";
import JoinGymCard from "@/components/os/member/JoinGymCard";
import { getCoaching, type CoachingView } from "@/lib/os/coaching";
import { listMemberBookings, type MemberBookingRow } from "@/lib/os/classes";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

const DEMO_STATS = [
  { label: "This week", value: "4 / 6", hint: "sessions", icon: Dumbbell },
  { label: "Streak", value: "12", hint: "days", icon: Flame },
  { label: "Volume", value: "18.4t", hint: "lifted", icon: TrendingUp },
  { label: "PRs", value: "03", hint: "this month", icon: Medal },
];

const DEMO_WEEK = [
  { day: "Mon", focus: "Push", done: true },
  { day: "Tue", focus: "Pull", done: true },
  { day: "Wed", focus: "Legs", done: true },
  { day: "Thu", focus: "Rest", done: false },
  { day: "Fri", focus: "Push", done: false },
  { day: "Sat", focus: "Pull", done: false },
  { day: "Sun", focus: "Active", done: false },
];

export default async function DashboardPage() {
  const user = await requireUser();
  const firstName = user.name.split(" ")[0] || "Freak";

  let home: Awaited<ReturnType<typeof getMemberHome>> = null;
  try {
    home = await getMemberHome(user.id);
  } catch {
    home = null;
  }

  let memberClasses: ClassRow[] = [];
  let memberBookings: MemberBookingRow[] = [];
  let coaching: CoachingView | null = null;
  if (home?.gymId && isDbConfigured()) {
    try {
      [memberClasses, memberBookings, coaching] = await Promise.all([
        listClasses(home.gymId),
        listMemberBookings(home.gymId, home.memberId),
        getCoaching(home.gymId, home.memberId).catch(() => null),
      ]);
    } catch {
      memberClasses = [];
      memberBookings = [];
      coaching = null;
    }
  }

  let qrDataUrl: string | null = null;
  if (home?.memberId && home.gymId) {
    try {
      const token = createQrToken(home.memberId, home.gymId);
      qrDataUrl = await QRCode.toDataURL(token, { margin: 1, width: 336 });
    } catch {
      qrDataUrl = null;
    }
  }

  const stats = home
    ? [
        { label: "Plan days left", value: home.daysLeft != null ? String(home.daysLeft) : "—", hint: home.planEnd ? `till ${formatDateIST(home.planEnd)}` : "no active plan", icon: Clock },
        { label: "Visits this month", value: String(home.visitsThisMonth), hint: `${home.streakDays}-day streak · ${home.xp} XP (${home.level})`, icon: Dumbbell },
        { label: "Dues pending", value: formatINR(home.duesPending), hint: home.duesCount > 0 ? `${home.duesCount} invoice(s)` : "nil 🎉", icon: IndianRupee },
        { label: "PT balance", value: String(home.ptBalance), hint: "sessions left", icon: Medal },
      ]
    : DEMO_STATS;

  return (
    <MemberShell name={user.name} memberCode={home?.memberCode}>
    <main className="relative min-h-dvh bg-[#05070a] px-4 py-10 text-white sm:px-6 lg:px-10">
      <div className="pointer-events-none absolute -top-40 right-0 size-[480px] rounded-full bg-[#0a8cff]/15 blur-[140px]" />

      <div className="relative mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-accent text-[11px] font-bold tracking-[0.3em] text-[#0a8cff] uppercase">
              THE FREAK GYM{home ? ` · ${home.memberCode}` : ""}
            </p>
            <h1 className="mt-1 font-display text-4xl uppercase sm:text-5xl">
              Welcome, <span className="text-transparent [-webkit-text-stroke:1.5px_#ffffff]">{firstName}</span>
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <form action={logout}>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-full border border-white/12 px-4 py-2.5 text-xs font-semibold text-white/70 transition hover:border-[#ff4d4d]/50 hover:text-white"
              >
                <LogOut className="h-4 w-4" /> Logout
              </button>
            </form>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full border border-white/12 px-4 py-2.5 text-xs font-semibold text-white/70 transition hover:border-[#0a8cff]/50 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" /> Back to site
            </Link>
          </div>
        </div>

        {/* Membership card (real data) */}
        {home && (
          <div id="membership" className="mt-6 scroll-mt-20 rounded-2xl border border-[#0a8cff]/25 bg-gradient-to-br from-[#0a8cff]/12 via-[#0b0f14] to-[#0b0f14] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-accent text-[10px] font-bold tracking-[0.22em] text-[#00b4ff] uppercase">
                  My Membership
                </p>
                <p className="mt-2 font-display text-3xl uppercase">
                  {home.planName ?? "No active plan"}
                </p>
                <p className="mt-1 text-xs text-white/45">
                  {home.planEnd
                    ? `Valid till ${formatDateIST(home.planEnd)} · ${home.daysLeft} days left`
                    : "Ask reception to assign your plan."}
                </p>
              </div>
              <span
                className={cn(
                  "rounded-md border px-2.5 py-1 text-[10px] font-bold uppercase",
                  home.status === "active"
                    ? "border-[#00e676]/30 bg-[#00e676]/10 text-[#7dffb8]"
                    : "border-amber-400/30 bg-amber-400/10 text-amber-300"
                )}
              >
                {home.status}
              </span>
            </div>

            <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0a8cff] to-[#00e676] transition-all"
                style={{ width: `${home.progressPct}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-white/40 tabular-nums">
              Plan {home.progressPct}% complete
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {home.duesPending > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] font-semibold text-[#ff8a8a]">
                  <CreditCard className="h-3.5 w-3.5" /> Dues {formatINR(home.duesPending)} — pay at reception
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3 py-2 text-[11px] font-semibold text-[#7dffb8]">
                  Dues nil ✓
                </span>
              )}
              {home.lastVisits[0] && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[11px] text-white/55">
                  <CalendarDays className="h-3.5 w-3.5 text-[#0a8cff]" /> Last visit {formatTimeIST(home.lastVisits[0])} ·{" "}
                  {formatDateIST(home.lastVisits[0].slice(0, 10))}
                </span>
              )}
            </div>
          </div>
        )}

        {!home && isDbConfigured() && user.role === "member" && <JoinGymCard />}

        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map(({ label, value, hint, icon: Icon }) => (
            <StatCard key={label} label={label} value={value} hint={hint} icon={Icon} />
          ))}
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <div id="visits" className="scroll-mt-20 rounded-2xl border border-white/10 bg-[#0b0f14] p-6 lg:col-span-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#00e676]" />
              <h2 className="font-accent text-[11px] font-bold tracking-[0.2em] text-white/70 uppercase">
                {home ? "Recent visits" : "This week"}
              </h2>
            </div>

            {home ? (
              home.lastVisits.length === 0 ? (
                <p className="mt-5 text-xs leading-relaxed text-white/45">
                  No check-in yet. Tell reception your name — they will check you in manually.
                </p>
              ) : (
                <ul className="mt-5 space-y-2">
                  {home.lastVisits.map((v, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 text-[12px]"
                    >
                      <span className="text-white/70">{formatDateIST(v.slice(0, 10))}</span>
                      <span className="inline-flex items-center gap-1.5 text-white/45 tabular-nums">
                        <Clock className="h-3 w-3 text-[#0a8cff]" /> {formatTimeIST(v)}
                      </span>
                    </li>
                  ))}
                </ul>
              )
            ) : (
              <>
                <div className="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-7">
                  {DEMO_WEEK.map((d) => (
                    <div
                      key={d.day}
                      className={`rounded-xl border p-3 text-center transition ${
                        d.done
                          ? "border-[#00e676]/35 bg-[#00e676]/10"
                          : "border-white/8 bg-white/[0.02]"
                      }`}
                    >
                      <p className="font-accent text-[10px] tracking-widest text-white/45 uppercase">
                        {d.day}
                      </p>
                      <p className="mt-2 text-xs font-semibold text-white/85">{d.focus}</p>
                      <span
                        className={`mt-2 mx-auto block h-1.5 w-1.5 rounded-full ${
                          d.done ? "bg-[#00e676]" : "bg-white/20"
                        }`}
                      />
                    </div>
                  ))}
                </div>
                <p className="mt-5 text-xs leading-relaxed text-white/45">
                  Demo preview hai. Real plan, visits aur dues upar “My Membership” me dikhenge —
                  database connect hone par.
                </p>
              </>
            )}
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#0a8cff]/30 bg-gradient-to-b from-[#0a8cff]/15 to-transparent p-6">
            <div>
              <p className="font-accent text-[10px] font-bold tracking-[0.2em] text-[#00b4ff] uppercase">
                Check-in
              </p>
              <p className="mt-3 font-display text-2xl leading-tight uppercase">
                {home?.planName ? (
                  <>
                    {home.planName}
                    <br />
                    <span className="text-white/45">
                      {home.daysLeft != null ? `${home.daysLeft} days left` : "—"}
                    </span>
                  </>
                ) : (
                  <>
                    Push Day
                    <br />
                    <span className="text-white/45">6:30 PM</span>
                  </>
                )}
              </p>
              <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-white/40">
                <QrCode className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0a8cff]" />
                {qrDataUrl
                  ? "Scan this QR at the reception gate — a new QR is generated every 30 seconds."
                  : "Dynamic QR check-in is coming soon. For now, check in at reception."}
              </p>
            </div>
            {qrDataUrl ? (
              <div className="mt-6">
                <QrCard qrDataUrl={qrDataUrl} />
              </div>
            ) : (
              <button
                disabled
                className="mt-6 cursor-not-allowed rounded-xl bg-[#0a8cff]/40 py-3 font-display text-sm tracking-wider text-[#031018]/70 uppercase"
              >
                QR coming soon
              </button>
            )}
          </div>
        </div>

        {home && coaching && (
          <MemberCoaching
            coaching={coaching}
            prefs={{
              weightUnit:
                ((user.unitsJson as { weight?: string } | null)?.weight ?? "kg") === "lbs"
                  ? "lbs"
                  : "kg",
              language: user.language ?? "en",
            }}
          />
        )}

        {home && (memberClasses.length > 0 || memberBookings.length > 0) && (
          <MemberClasses classes={memberClasses} bookings={memberBookings} />
        )}
      </div>
    </main>
    </MemberShell>
  );
}
