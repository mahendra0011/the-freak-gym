import type { Metadata } from "next";
import { Award, Flame, Medal, Trophy, Zap } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberHome } from "@/lib/os/memberView";
import { listAttendanceLeaders } from "@/lib/os/insights";
import { listActiveChallengesForMember } from "@/lib/os/challenges";
import { getCommunityProfile } from "@/lib/os/community";
import { formatDateIST } from "@/lib/os/format";
import JoinGymCard from "@/components/os/member/JoinGymCard";
import { ChallengeJoinButton, CommunityOptInToggle } from "@/components/os/member/CommunityPanels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Challenges" };

const LEVELS = [
  { name: "Rookie", min: 0 },
  { name: "Regular", min: 500 },
  { name: "Beast", min: 1500 },
  { name: "Freak", min: 3000 },
  { name: "Legend", min: 6000 },
] as const;

function levelProgress(xp: number) {
  const idx = Math.max(0, LEVELS.findIndex((l, i) => xp < (LEVELS[i + 1]?.min ?? Infinity)));
  const current = LEVELS[Math.max(0, idx)];
  const next = LEVELS[idx + 1] ?? null;
  const pct = next ? Math.min(100, Math.round(((xp - current.min) / (next.min - current.min)) * 100)) : 100;
  return { current, next, pct };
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

  const home = await getMemberHome(user.id).catch(() => null);
  const [leaders, myChallenges, profile] = home
    ? await Promise.all([
        listAttendanceLeaders(user.gymId, 30, { publicForMemberId: home.memberId }).catch(() => []),
        listActiveChallengesForMember(user.gymId, home.memberId).catch(() => []),
        getCommunityProfile(user.gymId, home.memberId).catch(() => null),
      ])
    : [[], [], null];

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
  const { current, next, pct } = levelProgress(home.xp);

  const badges = [
    { id: "first", label: "First Step", hint: "First XP", earned: home.xp > 0, icon: Zap },
    { id: "streak7", label: "7-Day Streak", hint: "7 days in a row", earned: home.streakDays >= 7, icon: Flame },
    { id: "visits8", label: "Half Century", hint: "8+ visits/month", earned: home.visitsThisMonth >= 8, icon: Medal },
    { id: "visits16", label: "Consistency King", hint: "16+ visits/month", earned: home.visitsThisMonth >= 16, icon: Trophy },
    { id: "prs", label: "PR Hunter", hint: "5+ PRs / 30 days", earned: (me?.prs ?? 0) >= 5, icon: Award },
    { id: "beast", label: "Beast Mode", hint: "Level Beast+", earned: home.xp >= 1500, icon: Flame },
  ];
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
          <p className="text-[11px] font-bold tracking-wider text-[#7cc4ff] uppercase">Engagement</p>
          <h1 className="mt-0.5 text-[24px] font-semibold tracking-[-0.03em] text-white sm:text-[26px]">
            Challenges &amp; XP
          </h1>
          <p className="mt-1 max-w-md text-[12px] text-white/70">
            Earn XP from check-ins, food logs and PRs. Join a challenge or climb the 30-day consistency leaderboard.
          </p>
        </div>
      </div>

      {/* Live custom challenges from the gym */}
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
                    {formatDateIST(c.startsOn)} → {formatDateIST(c.endsOn)} ·{" "}
                    {c.metric === "visits" ? "Most visits wins" : "Most PRs wins"} · {c.participants} joined
                  </p>
                  {c.description && <p className="mt-1 text-[11.5px] text-os-secondary">{c.description}</p>}
                </div>
                {c.status === "upcoming" ? (
                  <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 text-[9.5px] font-bold tracking-wider text-amber-300 uppercase">
                    Starts {formatDateIST(c.startsOn)}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[9.5px] font-bold tracking-wider text-emerald-300 uppercase">
                    Live
                  </span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-os-line bg-os-surface/70 py-2">
                  <p className="text-[16px] font-semibold tabular-nums text-os-text">
                    {c.joined ? c.myValue : "—"}
                  </p>
                  <p className="text-[9px] tracking-wider text-os-muted uppercase">Your {c.metric}</p>
                </div>
                <div className="rounded-xl border border-os-line bg-os-surface/70 py-2">
                  <p className="text-[16px] font-semibold tabular-nums text-os-text">
                    {c.myRank ? `#${c.myRank}` : "—"}
                  </p>
                  <p className="text-[9px] tracking-wider text-os-muted uppercase">Your rank</p>
                </div>
                <div className="rounded-xl border border-os-line bg-os-surface/70 py-2">
                  <p className="truncate px-1 text-[13px] font-semibold text-os-text">{c.leaderName ?? "—"}</p>
                  <p className="text-[9px] tracking-wider text-os-muted uppercase">Leader ({c.leaderValue})</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10.5px] text-os-muted">
                  {c.joined
                    ? "You are on the leaderboard. Keep logging visits and PRs."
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
            <p className="text-[10px] font-bold tracking-wider text-os-muted uppercase">Level</p>
            <p className="text-2xl font-semibold text-os-text">{current.name}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-semibold tabular-nums text-os-accent">{home.xp}</p>
            <p className="text-[10px] tracking-wider text-os-muted uppercase">XP</p>
          </div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-os-raised">
          <div className="h-full rounded-full bg-os-accent transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-[11px] text-os-muted">
          {next ? `${next.min - home.xp} XP to ${next.name}` : "Top level — Legend!"}
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-os-line bg-os-surface/60 py-2">
            <p className="text-lg font-semibold tabular-nums text-os-text">{home.streakDays}</p>
            <p className="text-[9px] tracking-wider text-os-muted uppercase">Streak</p>
          </div>
          <div className="rounded-xl border border-os-line bg-os-surface/60 py-2">
            <p className="text-lg font-semibold tabular-nums text-os-text">{home.visitsThisMonth}</p>
            <p className="text-[9px] tracking-wider text-os-muted uppercase">Visits/mo</p>
          </div>
          <div className="rounded-xl border border-os-line bg-os-surface/60 py-2">
            <p className="text-lg font-semibold tabular-nums text-os-text">{me?.prs ?? 0}</p>
            <p className="text-[9px] tracking-wider text-os-muted uppercase">PRs/30d</p>
          </div>
        </div>
      </div>

      {/* Badges */}
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold text-os-text">Badges</h2>
          <span className="text-[10px] text-os-muted">
            {earnedCount}/{badges.length} earned
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {badges.map((b) => (
            <div
              key={b.id}
              className={cn(
                "rounded-xl border p-3 text-center transition",
                b.earned ? "border-os-accent/40 bg-os-accent/10" : "border-os-line bg-os-raised/40 opacity-60"
              )}
            >
              <b.icon className={cn("mx-auto h-5 w-5", b.earned ? "text-os-accent" : "text-os-muted")} />
              <p className="mt-1.5 text-[11px] font-semibold text-os-text">{b.label}</p>
              <p className="text-[9px] text-os-muted">{b.hint}</p>
            </div>
          ))}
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
            Leaderboard is empty — check in and rankings build automatically.
          </p>
        ) : (
          <ul className="divide-y divide-os-line">
            {leaders.slice(0, 15).map((l, i) => {
              const isMe = l.memberId === home.memberId;
              return (
                <li
                  key={l.memberId}
                  className={cn("flex items-center gap-3 px-4 py-2.5 text-[12px]", isMe && "bg-os-accent/10")}
                >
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
