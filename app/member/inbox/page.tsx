import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquare, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import MemberChatPanel from "@/components/os/member/MemberChatPanel";
import AiCoachPanel from "@/components/os/member/AiCoachPanel";
import JoinGymCard from "@/components/os/member/JoinGymCard";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inbox" };

export default async function MemberInboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Inbox</h1>
        <p className="text-[12px] text-os-muted">Inbox opens once the database is configured.</p>
        <JoinGymCard />
      </div>
    );
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Inbox</h1>
        <p className="text-[12px] text-os-muted">Join with your gym code first.</p>
        <JoinGymCard />
      </div>
    );
  }

  const sp = await searchParams;
  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const tab = rawTab === "ai" ? "ai" : "chat";

  const tabs = [
    { id: "chat", label: "Gym chat", hint: "Owner / trainer", icon: MessageSquare },
    { id: "ai", label: "AI Coach", hint: "Gemini fitness assistant", icon: Sparkles },
  ] as const;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold tracking-wider text-os-muted uppercase">Messages</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Inbox</h1>
        <p className="mt-1 text-[12px] text-os-muted">
          One place for your gym chat and the AI coach.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-os-line bg-os-surface p-1.5">
        {tabs.map((t) => {
          const active = tab === t.id;
          const Icon = t.icon;
          return (
            <Link
              key={t.id}
              href={`/member/inbox?tab=${t.id}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3 py-2.5 transition",
                active ? "bg-os-accent text-[#031018]" : "text-os-secondary hover:bg-os-raised hover:text-os-text"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-semibold">{t.label}</span>
                <span className={cn("block truncate text-[10px]", active ? "text-[#031018]/70" : "text-os-muted")}>
                  {t.hint}
                </span>
              </span>
            </Link>
          );
        })}
      </div>

      {tab === "ai" ? <AiCoachPanel /> : <MemberChatPanel />}
    </div>
  );
}
