import type { Metadata } from "next";
import { Award, Flame, Medal, Trophy, Zap } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberHome } from "@/lib/os/memberView";
import { listAttendanceLeaders } from "@/lib/os/insights";
import { ensureMonthlyChallenges, listActiveChallengesForMember, metricLabel } from "@/lib/os/challenges";
import { getCommunityProfile } from "@/lib/os/community";
import { getMemberGamification } from "@/lib/os/wellness";
import { formatDateIST } from "@/lib/os/format";
import JoinGymCard from "@/components/os/member/JoinGymCard";
import { ChallengeJoinButton, CommunityOptInToggle } from "@/components/os/member/CommunityPanels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Challenges" };

function badgeIcon(id: string) {
  if (id.startsWith("streak")) return Flame;
  if (id.startsWith("visits")) return Medal;
  if (id === "first_step" || id === "first_workout") return Zap;
  if (id === "beast" || id === "freak") return Flame;
  return Award;
}

export default async function MemberChallengesPage() {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Challenges</h1>
        <p className="text-[12px] text-os-muted">The leaderboard will appear once the database is configured.</p>
        <JoinGymCard />
      </div>
    );
  }

  // Auto-create this month's gym challenges (visits, steps, plank, PRs) once per month.
  await ensureMonthlyChallenges(user.gymId);

  const home = await getMemberHome(user.id).catch(() => null);
  const [leaders, myChallenges, profile, gamification] = home
    ? await Promise.all([
        listAttendanceLeaders(user.gymId, 30, { publicForMemberId: home.memberId }).catch(() => []),
        listActiveChallengesForMember(user.gymId, home.memberId).catch(() => []),
        getCommunityProfile(user.gymId, home.memberId).catch(() => null),
        getMemberGamification(user.gymId, home.memberId).catch(() => null),
      ])
    : [[], [], null, null];

  if (!home) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Challenges</h1>
        <p className="text-[12px] text-os-muted">Join with your gym code first.</p>
        <JoinGymCard />
      </div>
    );
  }

  const me = leaders.find((l) => l.memberId === home.memberId);
  const rank = leaders.findIndex((l) => l.memberId === home.memberId) + 1;
  const xp = gamification?.xp ?? home.xp;
  const streakDays = gamification?.streakDays ?? home.streakDays;
  const level = gamification?.level ?? { name: "Rookie", min: 0, next: { name: "Regular", min: 500 }, pct: 0, index: 0 };
  const badges = gamification?.badges ?? [];
  const earnedCount = badges.filter((b) => b.earned).length;

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl border border-os-line bg-os-surface">
        <img
          src="/images/generated/challenge-trophy.jpg"
          alt="Fitness championship trophy"
          className="h-36 w-full object-cover opacity-55 sm:h-44"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#05070a] via-[#05070a]/80 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-center px-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7cc4ff]">Engagement</p>
          <h1 className="mt-0.5 text-[24px] font-semibold tracking-[-0.03em] text-white sm:text-[26px]">
            Challenges &amp; XP
          </h1>
          <p className="mt-1 max-w-md text-[12px] text-white/70">
            Earn XP from check-ins, food logs, wellness habits and PRs. Join a monthly challenge or climb the 30-day consistency
            leaderboard.
          </p>
        </div>
      </div>

      {/* Live custom + monthly challenges from the gym */}
      {myChallenges.length > 0 && (
        <section className="space-y-2.5">
          {myChallenges.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-os-accent/30 bg-gradient-to-br from-os-accent/12 to-transparent p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[14px] font-semibold text-os-text">
                    <Trophy className="h-4 w-4 shrink-0 text-os-accent" />
                    <span className="truncate">{c.title}</span>
                  </p>
                  <p className="mt-1 text-[11px] text-os-muted">
                    {formatDateIST(c.startsOn)} to {formatDateIST(c.endsOn)} | {metricLabel(c.metric)} | {c.participants} joined
                  </p>
                  {c.description && <p className="mt-1 text-[11.5px] text-os-secondary">{c.description}</p>}
                </div>
                {c.status === "upcoming" ? (
                  <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
                    Starts {formatDateIST(c.startsOn)}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-emerald-300">
                    Live
                  </span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-os-line bg-os-surface/70 py-2">
                  <p className="text-[16px] font-semibold tabular-nums text-os-text">{c.joined ? c.myValue : "-"}</p>
                  <p className="text-[9px] uppercase tracking-wider text-os-muted">Your {metricLabel(c.metric)}</p>
                </div>
                <div className="rounded-xl border border-os-line bg-os-surface/70 py-2">
                  <p className="text-[16px] font-semibold tabular-nums text-os-text">{c.myRank ? `#${c.myRank}` : "-"}</p>
                  <p className="text-[9px] uppercase tracking-wider text-os-muted">Your rank</p>
                </div>
                <div className="rounded-xl border border-os-line bg-os-surface/70 py-2">
                  <p className="truncate px-1 text-[13px] font-semibold text-os-text">{c.leaderName ?? "-"}</p>
                  <p className="text-[9px] uppercase tracking-wider text-os-muted">Leader ({c.leaderValue})</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10.5px] text-os-muted">
                  {c.joined
                    ? "You are on the leaderboard. Keep logging to climb."
                    : "Only joined members are ranked. Your activity counts from when you join."}
                </p>
                {c.status !== "ended" && <ChallengeJoinButton challengeId={c.id} joined={c.joined} />}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Level card */}
      <div className="rounded-2xl border border-os-line bg-gradient-to-br from-os-accent-soft to-transparent p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Level</p>
            <p className="text-2xl font-semibold text-os-text">{level.name}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-semibold tabular-nums text-os-accent">{xp}</p>
            <p className="text-[10px] uppercase tracking-wider text-os-muted">XP</p>
          </div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-os-raised">
          <div className="h-full rounded-full bg-os-accent transition-all" style={{ width: `${level.pct}%` }} />
        </div>
        <p className="mt-2 text-[11px] text-os-muted">
          {level.next ? `${level.next.min - xp} XP to ${level.next.name}` : "Top level - Legend!"}
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-os-line bg-os-surface/60 py-2">
            <p className="text-lg font-semibold tabular-nums text-os-text">{streakDays}</p>
            <p className="text-[9px] uppercase tracking-wider text-os-muted">Day streak</p>
          </div>
          <div className="rounded-xl border border-os-line bg-os-surface/60 py-2">
            <p className="text-lg font-semibold tabular-nums text-os-text">{gamification?.stats.visitsThisMonth ?? home.visitsThisMonth}</p>
            <p className="text-[9px] uppercase tracking-wider text-os-muted">Visits/mo</p>
          </div>
          <div className="rounded-xl border border-os-line bg-os-surface/60 py-2">
            <p className="text-lg font-semibold tabular-nums text-os-text">{me?.prs ?? 0}</p>
            <p className="text-[9px] uppercase tracking-wider text-os-muted">PRs/30d</p>
          </div>
        </div>
        {gamification && gamification.xpBreakdown.length > 0 && (
          <details className="mt-3 rounded-xl border border-os-line bg-os-surface/60 px-3 py-2">
            <summary className="cursor-pointer text-[11px] font-semibold text-os-accent">How your XP adds up</summary>
            <ul className="mt-2 space-y-1">
              {gamification.xpBreakdown.map((x) => (
                <li key={x.label} className="flex items-center justify-between text-[11px] text-os-secondary">
                  <span>{x.label}</span>
                  <span className="tabular-nums text-os-muted">+{x.xp}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {/* Badges */}
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold text-os-text">Badges</h2>
          <span className="text-[10px] text-os-muted">
            {earnedCount}/{badges.length} earned
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {badges.map((b) => {
            const Icon = badgeIcon(b.id);
            return (
              <div
                key={b.id}
                className={cn(
                  "rounded-xl border p-3 text-center transition",
                  b.earned ? "border-os-accent/40 bg-os-accent/10" : "border-os-line bg-os-raised/40 opacity-60"
                )}
              >
                <Icon className={cn("mx-auto h-5 w-5", b.earned ? "text-os-accent" : "text-os-muted")} />
                <p className="mt-1.5 text-[11px] font-semibold text-os-text">{b.label}</p>
                <p className="text-[9px] leading-snug text-os-muted">{b.hint}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Leaderboard */}
      <section className="rounded-2xl border border-os-line bg-os-surface">
        <div className="flex items-center justify-between border-b border-os-line px-4 py-3">
          <h2 className="text-[13px] font-semibold text-os-text">30-day leaderboard</h2>
          {rank > 0 && (
            <span className="rounded-full bg-os-accent/15 px-2 py-0.5 text-[10px] font-semibold text-os-accent">
              Your rank #{rank}
            </span>
          )}
        </div>
        <div className="border-b border-os-line px-4 py-3">
          <CommunityOptInToggle optIn={profile?.optIn ?? false} compact />
        </div>
        {leaders.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-os-muted">
            Leaderboard is empty - check in and rankings build automatically.
          </p>
        ) : (
          <ul className="divide-y divide-os-line">
            {leaders.slice(0, 15).map((l, i) => {
              const isMe = l.memberId === home.memberId;
              return (
                <li key={l.memberId} className={cn("flex items-center gap-3 px-4 py-2.5 text-[12px]", isMe && "bg-os-accent/10")}>
                  <span className="w-6 shrink-0 font-mono text-[11px] text-os-muted">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium text-os-text">
                    {l.name}
                    {isMe && <span className="ml-1.5 text-[9px] font-bold text-os-accent">YOU</span>}
                  </span>
                  <span className="tabular-nums text-os-secondary">{l.visits} visits</span>
                  <span className="w-14 text-right tabular-nums text-os-muted">{l.prs} PR</span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="border-t border-os-line px-4 py-2.5 text-[10.5px] text-os-muted">
          Only members who opt in are listed here (you always see your own row).
        </p>
      </section>
    </div>
  );
}
