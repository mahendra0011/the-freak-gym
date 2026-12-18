import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Flame, Trophy, Users } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import {
  getCommunityProfile,
  listCommunityFeed,
  listFriendActivity,
  listFriends,
} from "@/lib/os/community";
import FriendsPanel, { CommunityOptInToggle } from "@/components/os/member/CommunityPanels";
import JoinGymCard from "@/components/os/member/JoinGymCard";

export const metadata: Metadata = { title: "Community" };

export default async function MemberCommunityPage() {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Community</h1>
        <p className="text-[12px] text-os-muted">Community opens once the database is configured.</p>
        <JoinGymCard />
      </div>
    );
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Community</h1>
        <p className="text-[12px] text-os-muted">Join with your gym code first.</p>
        <JoinGymCard />
      </div>
    );
  }

  const [profile, friends, feed, activity] = await Promise.all([
    getCommunityProfile(user.gymId, memberId).catch(() => null),
    listFriends(user.gymId, memberId).catch(() => ({ friends: [], incoming: [], outgoing: [] })),
    listCommunityFeed(user.gymId, memberId).catch(() => []),
    listFriendActivity(user.gymId, memberId).catch(() => []),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold tracking-wider text-os-muted uppercase">Together</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Community</h1>
        <p className="mt-1 text-[12px] text-os-muted">
          Add gym friends, share updates and cheer each other on. Friends only see what you choose to share.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold tracking-wider text-os-muted uppercase">
            <Users className="h-3.5 w-3.5 text-os-accent" /> Friends
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-os-text">{friends.friends.length}</p>
          <p className="text-[10.5px] text-os-muted">
            {friends.incoming.length > 0
              ? `${friends.incoming.length} pending request${friends.incoming.length === 1 ? "" : "s"}`
              : "No pending requests"}
          </p>
        </div>
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex items-center gap-2 text-[10px] font-bold tracking-wider text-os-muted uppercase">
            <Flame className="h-3.5 w-3.5 text-os-warning" /> Updates
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-os-text">{feed.length}</p>
          <p className="text-[10.5px] text-os-muted">posts from you and friends</p>
        </div>
        <Link
          href="/member/challenges"
          className="group rounded-2xl border border-os-line bg-os-surface p-4 transition hover:border-os-accent/40"
        >
          <div className="flex items-center gap-2 text-[10px] font-bold tracking-wider text-os-muted uppercase">
            <Trophy className="h-3.5 w-3.5 text-os-accent" /> Challenges
          </div>
          <p className="mt-1.5 text-[13px] font-semibold text-os-text">Join a challenge</p>
          <p className="text-[10.5px] text-os-muted">Compete for most visits and PRs</p>
        </Link>
      </div>

      <CommunityOptInToggle optIn={profile?.optIn ?? false} />

      <FriendsPanel lists={friends} feed={feed} />

      <section className="rounded-2xl border border-os-line bg-os-surface">
        <div className="flex items-center justify-between border-b border-os-line px-4 py-3">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold text-os-text">
            <Activity className="h-4 w-4 text-os-accent" /> Friends this week
          </h2>
          <span className="text-[10px] text-os-muted">Visits and PRs in the last 7 days</span>
        </div>
        {activity.length === 0 ? (
          <p className="px-4 py-6 text-center text-[11.5px] text-os-muted">
            Add friends to see how their week is going.
          </p>
        ) : (
          <ul className="divide-y divide-os-line/70">
            {activity.map((a) => (
              <li key={a.memberId} className="flex items-center gap-3 px-4 py-2.5 text-[12px]">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-os-accent/10 text-[10px] font-bold text-os-accent">
                  {a.name
                    .split(" ")
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-os-text">{a.name}</span>
                  <span className="block font-mono text-[10px] text-os-muted">{a.memberCode}</span>
                </span>
                <span className="tabular-nums text-os-secondary">{a.visits} visits</span>
                <span className="w-14 text-right tabular-nums text-os-muted">{a.prs} PR</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
