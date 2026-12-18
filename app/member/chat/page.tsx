import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import MemberChatPanel from "@/components/os/member/MemberChatPanel";
import JoinGymCard from "@/components/os/member/JoinGymCard";

export const metadata: Metadata = { title: "Chat" };

export default async function MemberChatPage() {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Chat</h1>
        <p className="text-[12px] text-os-muted">Chat opens once the database is configured.</p>
        <JoinGymCard />
      </div>
    );
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Chat</h1>
        <p className="text-[12px] text-os-muted">Join with your gym code first.</p>
        <JoinGymCard />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Support</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Chat</h1>
        <p className="mt-1 text-[12px] text-os-muted">
          Ask anything about diet, workouts or membership. It appears in the owner&apos;s Messages inbox.
        </p>
        <Link
          href="/member/inbox?tab=chat"
          className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-os-accent hover:underline"
        >
          Open unified inbox
        </Link>
      </div>
      <MemberChatPanel />
    </div>
  );
}
