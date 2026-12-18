import type { Metadata } from "next";
import Link from "next/link";
import { Inbox } from "lucide-react";
import AiCoachPanel from "@/components/os/member/AiCoachPanel";

export const metadata: Metadata = { title: "AI Coach" };

export default function MemberAiCoachPage() {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Link
          href="/member/inbox?tab=ai"
          className="inline-flex items-center gap-1.5 rounded-lg border border-os-line bg-os-surface px-2.5 py-1.5 text-[11px] font-semibold text-os-secondary transition hover:border-os-accent/40 hover:text-os-text"
        >
          <Inbox className="h-3.5 w-3.5" /> Open unified inbox
        </Link>
      </div>
      <AiCoachPanel />
    </div>
  );
}
