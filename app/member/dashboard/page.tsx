import Link from "next/link";
import {
  Activity,
  Apple,
  CalendarClock,
  Dumbbell,
  Flame,
  MessageSquare,
  QrCode,
  ScanLine,
  Sparkles,
  TrendingUp,
  Trophy,
  Wallet,
  Zap,
} from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId, getMember } from "@/lib/os/members";
import { getMemberHome } from "@/lib/os/memberView";
import { attendanceSummary } from "@/lib/os/attendance";
import { getCoaching, type CoachingView } from "@/lib/os/coaching";
import { formatINR, formatDateIST, formatTimeIST, istDate } from "@/lib/os/format";
import { todayIST } from "@/lib/os/membership";
import { cn } from "@/lib/utils";
import OneTapCheckInButton from "@/components/os/member/OneTapCheckInButton";
import AppDownloadCard from "@/components/os/member/AppDownloadCard";
import WaterTracker from "@/components/os/member/WaterTracker";

const CARD = "rounded-2xl border border-os-line bg-os-surface p-5 text-left";

const MEAL_LABEL: Record<string, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snack: "Snack",
  post_workout: "Post-workout",
  dinner: "Dinner",
};

/** Compact SVG calorie ring (server-rendered, no JS). */
function CalorieRing({ consumed, target, remaining }: { consumed: number; target: number; remaining: number }) {
  const pct = target > 0 ? Math.min(100, Math.round((consumed / target) * 100)) : 0;
  const r = 42;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;
  const over = target > 0 && consumed > target;
  return (
    <div className="relative h-[112px] w-[112px] shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-os-raised" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c - dash}`}
          className={over ? "text-rose-400" : "text-emerald-400"}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[20px] font-semibold tabular-nums leading-none text-os-text">{consumed}</span>
        <span className="mt-0.5 text-[9.5px] text-os-muted">of {target > 0 ? target : "—"} kcal</span>
        <span className={cn("mt-1 text-[9.5px] font-semibold", over ? "text-rose-300" : "text-os-success")}>
          {target > 0 ? (over ? `${consumed - target} over` : `${remaining} left`) : "Set goal"}
        </span>
      </div>
    </div>
  );
}

function pct(part: number, total: number) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((part / total) * 100)));
}

export default async function MemberDashboardPage() {
  const user = await requireUser();
  const today = todayIST();
  let crowd = { today: 0, inside: 0 };

  let demo = true;
  let status = "active";
  let joinedOn = today;
  let memberCode = "—";
  let planName: string | null = null;
  let planEnd: string | null = null;
  let daysLeft = 0;
  let progressPct = 0;
  let visitsThisMonth = 0;
  let duesTotal = 0;
  let duesCount = 0;
  let streakDays = 0;
  let xp = 0;
  let level = "Rookie";
  let ptBalance = 0;
  let lastVisits: string[] = [];
  let pendingApproval = false;
  let coaching: CoachingView | null = null;

  if (user.gymId && isDbConfigured()) {
    // Live gym: never show demo values, even if a query fails (honest zeros above).
    demo = false;
    joinedOn = today;
    try {
      // Parallel fetch — member id lookup, home summary and gym crowd count at
      // once; then member + coaching together (fewer serial DB round-trips).
      const [memberId, home, crowdData] = await Promise.all([
        getMemberIdByUserId(user.gymId, user.id).catch(() => null),
        getMemberHome(user.id).catch(() => null),
        attendanceSummary(user.gymId).catch(() => ({ today: 0, inside: 0 })),
      ]);
      crowd = crowdData;
      if (memberId) {
        const [member, coachingData] = await Promise.all([
          getMember(user.gymId, memberId).catch(() => null),
          getCoaching(user.gymId, memberId).catch(() => null),
        ]);
        coaching = coachingData;
        if (member) {
          demo = false;
          status = member.status;
          joinedOn = member.joinedOn;
          memberCode = member.memberCode;
          if (member.status === "trial" && member.source === "self-signup") pendingApproval = true;
        }
        if (home) {
          planName = home.planName;
          planEnd = home.planEnd;
          daysLeft = home.daysLeft ?? 0;
          progressPct = home.progressPct;
          visitsThisMonth = home.visitsThisMonth;
          duesTotal = home.duesPending;
          duesCount = home.duesCount;
          streakDays = home.streakDays;
          xp = home.xp;
          level = home.level;
          ptBalance = home.ptBalance;
          lastVisits = home.lastVisits;
          status = home.status;
        }
      }
    } catch {
      // keep honest zeros; a DB error must never show demo values
    }
  }

  const kcalTarget = coaching?.target?.calories ?? 0;
  const proteinTarget = coaching?.target?.proteinG ?? 0;
  const kcalPct = pct(coaching?.todayKcal ?? 0, kcalTarget);
  const proteinPct = pct(coaching?.todayProtein ?? 0, proteinTarget);
  const waterGlasses = coaching?.waterGlasses ?? 0;
  const waterTargetGlasses = Math.max(1, Math.round((coaching?.waterTargetMl ?? 2500) / 250));

  const quickActions = [
    { href: "/member/qr", label: "QR Check-in", icon: QrCode, color: "text-os-accent" },
    { href: "/member/scan", label: "Gate Scan", icon: ScanLine, color: "text-[#0a8cff]" },
    { href: "/member/diet", label: "Diet Plan", icon: Apple, color: "text-emerald-400" },
    { href: "/member/workout", label: "Workout", icon: Dumbbell, color: "text-os-accent" },
    { href: "/member/ai-coach", label: "AI Coach", icon: Sparkles, color: "text-violet-400" },
    { href: "/member/chat", label: "Chat", icon: MessageSquare, color: "text-sky-400" },
    { href: "/member/progress", label: "Progress", icon: TrendingUp, color: "text-amber-400" },
    { href: "/member/challenges", label: "Challenges", icon: Trophy, color: "text-yellow-400" },
    { href: "/member/wearables", label: "Wearables", icon: Activity, color: "text-rose-400" },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">
            Welcome, {user.name.split(" ")[0]}
          </p>
          <h1 className="mt-0.5 text-[26px] font-semibold tracking-[-0.03em] text-os-text">
            Your gym dashboard
          </h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {memberCode !== "—" && (
              <span className="rounded-full border border-os-line bg-os-raised px-2.5 py-1 font-mono text-[10px] text-os-secondary">
                {memberCode}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full border border-orange-400/25 bg-orange-400/10 px-2.5 py-1 text-[10px] font-semibold text-orange-300">
              <Flame className="h-3 w-3" /> {streakDays}-day streak
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-os-accent/25 bg-os-accent/10 px-2.5 py-1 text-[10px] font-semibold text-os-accent">
              <Zap className="h-3 w-3" /> {xp.toLocaleString("en-IN")} XP · {level}
            </span>
            {ptBalance > 0 && (
              <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                {ptBalance} PT sessions left
              </span>
            )}
          </div>
        </div>
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-os-accent/30 bg-os-accent/20 text-sm font-bold text-os-accent">
          {user.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
        </div>
      </div>

      {/* Pending approval banner (self-signup joins) */}
      {pendingApproval && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4">
          <p className="text-[13px] font-semibold text-os-text">Membership awaiting approval</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-os-muted">
            Your gym-code signup is with the gym owner for approval. Entry at the gate will be
            allowed once approved — meanwhile you can set up your profile, diet and workouts.
          </p>
        </div>
      )}

      {/* Dues banner */}
      {duesTotal > 0 && (
        <Link
          href="/member/membership"
          className="flex items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 transition hover:bg-amber-400/15"
        >
          <Wallet className="h-5 w-5 shrink-0 text-amber-300" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-os-text">
              {formatINR(duesTotal)} dues pending ({duesCount} invoice{duesCount > 1 ? "s" : ""})
            </p>
            <p className="text-[11px] text-os-muted">Tap to pay online or at reception</p>
          </div>
        </Link>
      )}

      {/* Plan card */}
      <section className={cn(CARD, "border-os-accent/20 bg-gradient-to-br from-os-accent/10 to-transparent")}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">My Membership</p>
            <p className="mt-1 text-lg font-semibold capitalize text-os-text">
              {planName ?? (status === "active" ? "Active plan" : status.replace(/_/g, " "))}
            </p>
            <p className="mt-0.5 text-[12px] text-os-muted">
              {planEnd
                ? daysLeft >= 0
                  ? `Valid till ${formatDateIST(planEnd)} · ${daysLeft} day${daysLeft === 1 ? "" : "s"} left`
                  : `Expired on ${formatDateIST(planEnd)}`
                : "No active plan — visit reception to activate"}
            </p>
          </div>
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider",
              status === "active"
                ? "bg-emerald-400/15 text-emerald-300"
                : status === "expired" || status === "blocked"
                  ? "bg-red-400/15 text-red-300"
                  : "bg-amber-400/15 text-amber-300"
            )}
          >
            {status.replace(/_/g, " ")}
          </span>
        </div>
        {planEnd && (
          <div className="mt-3">
            <div className="h-2 overflow-hidden rounded-full bg-os-raised">
              <div className="h-full rounded-full bg-os-accent transition-all" style={{ width: `${progressPct}%` }} />
            </div>
            <p className="mt-1.5 text-[10.5px] text-os-muted">Plan {progressPct}% complete</p>
          </div>
        )}
        <div className="mt-4">
          <OneTapCheckInButton />
        </div>
      </section>

      {/* Today: diet + workout */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/member/diet" className={cn(CARD, "transition hover:border-os-accent/40")}>
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Today's food</p>
            <Apple className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-[22px] font-semibold tabular-nums text-os-text">
            {coaching?.todayKcal ?? 0}
            <span className="text-[13px] text-os-muted"> / {kcalTarget || "—"} kcal</span>
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-os-raised">
            <div className="h-full rounded-full bg-emerald-400" style={{ width: `${kcalPct}%` }} />
          </div>
          <p className="mt-2 text-[11px] text-os-muted">
            Protein: {Math.round(coaching?.todayProtein ?? 0)}g / {proteinTarget || "—"}g
            {proteinTarget ? ` (${proteinPct}%)` : ""}
          </p>
        </Link>

        <Link href="/member/workout" className={cn(CARD, "transition hover:border-os-accent/40")}>
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Today's workout</p>
            <Dumbbell className="h-4 w-4 text-os-accent" />
          </div>
          <p className="mt-2 text-[16px] font-semibold text-os-text">
            {coaching?.todayWorkout?.title ?? "Rest day"}
          </p>
          <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-os-muted">
            {coaching?.todayWorkout
              ? coaching.todayWorkout.exercises.map((e) => e.name).join(" · ")
              : "Open Workout to see your plan and log sets"}
          </p>
          {coaching && coaching.readiness != null && (
            <p className="mt-2 text-[11px] text-os-muted">
              Readiness <span className="font-semibold text-os-accent">{coaching.readiness}%</span>
            </p>
          )}
          {coaching && coaching.recentPrs.length > 0 && (
            <p className="mt-1.5 truncate text-[10.5px] text-os-muted">
              <Trophy className="mr-1 inline h-3 w-3 text-yellow-400" />
              Recent PR: <span className="text-os-secondary">{coaching.recentPrs[0]}</span>
            </p>
          )}
        </Link>
      </div>

      {/* Today at a glance */}
      <section className={CARD}>
        <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Today at a glance</p>
        <div className="mt-3 flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <CalorieRing
              consumed={coaching?.todayKcal ?? 0}
              target={kcalTarget}
              remaining={Math.max(0, kcalTarget - (coaching?.todayKcal ?? 0))}
            />
            <div className="min-w-[130px] space-y-2">
              <div>
                <div className="flex items-center justify-between text-[10.5px] text-os-muted">
                  <span>Protein</span>
                  <span className="tabular-nums">
                    {Math.round(coaching?.todayProtein ?? 0)} / {proteinTarget || "—"} g
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-os-raised">
                  <div className="h-full rounded-full bg-os-accent" style={{ width: `${proteinPct}%` }} />
                </div>
              </div>
              <p className="text-[10.5px] text-os-muted">
                {kcalTarget > 0
                  ? `${kcalPct}% of daily calories logged`
                  : "Complete onboarding to get calorie targets"}
              </p>
              <Link href="/member/diet" className="inline-block text-[11px] font-semibold text-os-accent hover:underline">
                Open diet log →
              </Link>
            </div>
          </div>

          <div className="grid flex-1 gap-4 border-t border-os-line pt-4 sm:grid-cols-2 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
            <WaterTracker glasses={waterGlasses} targetGlasses={waterTargetGlasses} />

            <div>
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Steps today</p>
                <Activity className="h-4 w-4 text-rose-400" />
              </div>
              <p className="mt-2 text-[22px] font-semibold tabular-nums text-os-text">
                {coaching?.stepsToday != null ? coaching.stepsToday.toLocaleString("en-IN") : "—"}
              </p>
              <p className="mt-1 text-[11px] text-os-muted">
                {coaching?.stepsToday != null
                  ? "Synced from your wearable / health app"
                  : "No steps synced today"}
              </p>
              <Link href="/member/wearables" className="mt-1.5 inline-block text-[11px] font-semibold text-os-accent hover:underline">
                Sync wearable →
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-4 border-t border-os-line pt-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Meal of the day (approved plan)</p>
          {coaching && coaching.approvedMealsToday.length > 0 ? (
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {coaching.approvedMealsToday.map((m, i) => (
                <div key={`${m.mealType}-${i}`} className="flex items-baseline justify-between gap-2 rounded-lg bg-os-raised px-2.5 py-1.5 text-[11.5px]">
                  <span className="text-os-muted">{MEAL_LABEL[m.mealType] ?? m.mealType}</span>
                  <span className="truncate text-right text-os-secondary">{m.foodName}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-os-muted">
              No approved plan meal for today yet — open Diet to request a plan or log your food.
            </p>
          )}
        </div>
      </section>

      {/* Quick actions */}
      <section>
        <h2 className="mb-2.5 text-[13px] font-semibold text-os-text">Quick actions</h2>
        <div className="grid grid-cols-4 gap-2">
          {quickActions.map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-os-line bg-os-surface px-2 py-3.5 text-center transition hover:border-os-accent/40"
            >
              <a.icon className={cn("h-5 w-5", a.color)} />
              <span className="text-[10.5px] font-medium leading-tight text-os-text">{a.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Stats + recent visits */}
      <div className="grid gap-3 sm:grid-cols-2">
        <section className={CARD}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">This month</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-[20px] font-semibold tabular-nums text-os-text">{visitsThisMonth}</p>
              <p className="text-[9.5px] uppercase tracking-wider text-os-muted">Visits</p>
            </div>
            <div>
              <p className="text-[20px] font-semibold tabular-nums text-os-text">{Math.max(0, daysLeft)}</p>
              <p className="text-[9.5px] uppercase tracking-wider text-os-muted">Days left</p>
            </div>
            <div>
              <p className="text-[20px] font-semibold tabular-nums text-os-text">{ptBalance}</p>
              <p className="text-[9.5px] uppercase tracking-wider text-os-muted">PT balance</p>
            </div>
          </div>
          <p className="mt-3 border-t border-os-line pt-2.5 text-[11px] text-os-muted">
            Member since {formatDateIST(joinedOn)} · Live Gym Crowd:{" "}
            <strong className="text-os-text">{crowd.inside} inside now</strong>{" "}
            ({crowd.inside < 10 ? "Quiet" : crowd.inside < 25 ? "Moderate" : "Busy"})
          </p>
        </section>

        <section className={CARD}>
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Recent visits</p>
            <Link href="/member/attendance" className="text-[11px] font-semibold text-os-accent">
              View all
            </Link>
          </div>
          {lastVisits.length === 0 ? (
            <p className="mt-3 text-[12px] text-os-muted">No check-ins yet — scan your QR at the gate.</p>
          ) : (
            <ul className="mt-2 divide-y divide-os-line/70">
              {lastVisits.slice(0, 5).map((v, i) => (
                <li key={i} className="flex items-center justify-between py-1.5 text-[12px]">
                  <span className="inline-flex items-center gap-1.5 text-os-secondary">
                    <CalendarClock className="h-3.5 w-3.5 text-os-muted" />
                    {formatDateIST(istDate(v))}
                  </span>
                  <span className="tabular-nums text-os-muted">{formatTimeIST(v)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <AppDownloadCard />

      {demo && (
        <div className={CARD}>
          <p className="text-[12px] text-os-muted">
            {isDbConfigured()
              ? "Your member record was not found in this gym. Join with a gym code or get admitted at reception."
              : "Demo mode — database is not configured. Set DATABASE_URL for real data."}
          </p>
        </div>
      )}

    </div>
  );
}
