import type { Metadata } from "next";
import Link from "next/link";
import { Activity, CalendarHeart, FileText, HeartPulse, ScanLine, Utensils } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import {
  getActiveInjuryPlan,
  getFastingMode,
  getMemberGamification,
  getMoodInsights,
  getRecoveryToday,
  listBodyScans,
  listHealthReports,
  listInjuries,
} from "@/lib/os/wellness";
import { getDietSyncView } from "@/lib/os/dietSync";
import { getCoaching } from "@/lib/os/coaching";
import { todayIST } from "@/lib/os/membership";
import WellnessCheckinPanel from "@/components/os/member/WellnessCheckinPanel";
import InjuryPanel from "@/components/os/member/InjuryPanel";
import HealthReportPanel from "@/components/os/member/HealthReportPanel";
import BodyScanPanel from "@/components/os/member/BodyScanPanel";
import FastingPlanner from "@/components/os/member/FastingPlanner";
import JoinGymCard from "@/components/os/member/JoinGymCard";

export const metadata: Metadata = { title: "Wellness" };

const TABS = [
  { id: "daily", label: "Daily check-in", icon: Activity },
  { id: "injury", label: "Injury mode", icon: HeartPulse },
  { id: "reports", label: "Health reports", icon: FileText },
  { id: "scan", label: "Body scan", icon: ScanLine },
  { id: "fasting", label: "Fasting planner", icon: CalendarHeart },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default async function MemberWellnessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const rawTab = typeof sp.tab === "string" ? sp.tab : "daily";
  const tab: TabId = TABS.some((t) => t.id === rawTab) ? (rawTab as TabId) : "daily";

  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Wellness</h1>
        <p className="text-[12px] text-os-muted">Your wellness tools will appear once the database is configured.</p>
        <JoinGymCard />
      </div>
    );
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Wellness</h1>
        <p className="text-[12px] text-os-muted">Join with your gym code first.</p>
        <JoinGymCard />
      </div>
    );
  }

  const gymId = user.gymId;
  const today = todayIST();

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Recovery and habits</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Wellness</h1>
        <p className="mt-1 max-w-2xl text-[12px] text-os-muted">
          Recovery score, daily habits, injury mode, body-fat range, fasting plans and health report explanations - all in one place.
        </p>
      </div>

      <nav className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const active = t.id === tab;
          return (
            <Link
              key={t.id}
              href={t.id === "daily" ? "/member/wellness" : `/member/wellness?tab=${t.id}`}
              className={
                active
                  ? "inline-flex items-center gap-1.5 rounded-xl border border-os-accent bg-os-accent/10 px-3 py-2 text-[12px] font-semibold text-os-accent"
                  : "inline-flex items-center gap-1.5 rounded-xl border border-os-line bg-os-surface px-3 py-2 text-[12px] font-semibold text-os-secondary hover:border-os-accent/40"
              }
            >
              <t.icon className="h-3.5 w-3.5" /> {t.label}
            </Link>
          );
        })}
      </nav>

      {tab === "daily" && <DailyTab gymId={gymId} memberId={memberId} today={today} />}
      {tab === "injury" && <InjuryTab gymId={gymId} memberId={memberId} />}
      {tab === "reports" && <ReportsTab gymId={gymId} memberId={memberId} />}
      {tab === "scan" && <ScanTab gymId={gymId} memberId={memberId} />}
      {tab === "fasting" && <FastingTab gymId={gymId} memberId={memberId} />}
    </div>
  );
}

async function DailyTab({ gymId, memberId, today }: { gymId: string; memberId: string; today: string }) {
  const [recovery, insights, gamification, sync, coaching] = await Promise.all([
    getRecoveryToday(gymId, memberId),
    getMoodInsights(gymId, memberId).catch(() => ({ insights: [], avgMood: null, avgSleep: null, avgStress: null })),
    getMemberGamification(gymId, memberId),
    getDietSyncView(gymId, memberId).catch(() => null),
    getCoaching(gymId, memberId).catch(() => null),
  ]);

  const todayWorkout = coaching?.todayWorkout ?? null;

  return (
    <div className="space-y-4">
      <WellnessCheckinPanel
        today={today}
        log={recovery.log}
        recovery={recovery.result}
        insights={insights.insights}
        gamification={{
          xp: gamification.xp,
          xpBreakdown: gamification.xpBreakdown,
          streakDays: gamification.streakDays,
          level: gamification.level,
          badges: gamification.badges,
          earnedBadges: gamification.earnedBadges,
        }}
        wearableSleep={recovery.wearableSleepHours}
        hardSets48h={recovery.hardSets48h}
      />

      {sync && sync.hasBaseTarget && (
        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Utensils className="h-4 w-4 text-os-accent" />
            <h2 className="text-[13px] font-semibold text-os-text">Today&apos;s gym-synced fuel</h2>
            <span className="ml-auto rounded-full border border-os-line bg-os-raised px-2 py-0.5 text-[10px] font-semibold text-os-muted">
              {sync.adjustment.dayLabel}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-os-line bg-os-raised/50 p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Calories</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-text">
                {sync.final.calories}
                {sync.adjustment.deltaKcal !== 0 && (
                  <span className={sync.adjustment.deltaKcal > 0 ? "ml-1 text-[10px] font-normal text-os-success" : "ml-1 text-[10px] font-normal text-os-warning"}>
                    {sync.adjustment.deltaKcal > 0 ? "+" : ""}
                    {sync.adjustment.deltaKcal} vs base
                  </span>
                )}
              </p>
            </div>
            <div className="rounded-xl border border-os-line bg-os-raised/50 p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Protein</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-text">{sync.final.proteinG} g</p>
            </div>
            <div className="rounded-xl border border-os-line bg-os-raised/50 p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Carbs</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-text">
                {sync.final.carbsG} g
                {sync.adjustment.deltaCarbs !== 0 && (
                  <span className="ml-1 text-[10px] font-normal text-os-accent">
                    {sync.adjustment.deltaCarbs > 0 ? "+" : ""}
                    {sync.adjustment.deltaCarbs}
                  </span>
                )}
              </p>
            </div>
            <div className="rounded-xl border border-os-line bg-os-raised/50 p-2.5">
              <p className="text-[9px] uppercase tracking-wider text-os-muted">Fat</p>
              <p className="text-[16px] font-semibold tabular-nums text-os-text">{sync.final.fatG} g</p>
            </div>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-os-muted">{sync.adjustment.note}</p>
          {sync.fastingLabel && sync.fastingNote && (
            <p className="mt-1 text-[11px] leading-relaxed text-os-accent">
              {sync.fastingLabel} plan active: {sync.fastingNote}
            </p>
          )}
          <p className="mt-1 text-[10.5px] text-os-muted">
            Eaten today: {sync.todayKcal} kcal, {sync.todayProtein} g protein.
            {todayWorkout ? ` Planned workout: ${todayWorkout}.` : sync.hasWorkout ? " Workout logged today." : " Nothing logged yet - treated as a rest day."}{" "}
            <Link href="/member/diet" className="font-semibold text-os-accent hover:underline">
              Open diet plan
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}

async function InjuryTab({ gymId, memberId }: { gymId: string; memberId: string }) {
  const [injuries, active] = await Promise.all([listInjuries(gymId, memberId), getActiveInjuryPlan(gymId, memberId)]);
  return <InjuryPanel injuries={injuries} active={active} />;
}

async function ReportsTab({ gymId, memberId }: { gymId: string; memberId: string }) {
  const reports = await listHealthReports(gymId, memberId, 10);
  return <HealthReportPanel history={reports} />;
}

async function ScanTab({ gymId, memberId }: { gymId: string; memberId: string }) {
  const scans = await listBodyScans(gymId, memberId, 12);
  return <BodyScanPanel history={scans} />;
}

async function FastingTab({ gymId, memberId }: { gymId: string; memberId: string }) {
  const [mode, sync] = await Promise.all([getFastingMode(gymId, memberId), getDietSyncView(gymId, memberId).catch(() => null)]);
  return <FastingPlanner initialMode={mode} currentCalories={sync?.adjustment.base.calories || null} />;
}
