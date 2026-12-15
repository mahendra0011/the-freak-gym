import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, MessageCircle, Phone } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getAttentionItems, type AttentionItem } from "@/lib/os/attention";
import PageHeader from "@/components/os/PageHeader";

export const metadata: Metadata = { title: "Needs Attention" };

const TONE: Record<AttentionItem["tone"], string> = {
  amber: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  red: "border-[#ff4d4d]/25 bg-[#ff4d4d]/10 text-[#ff8a8a]",
  green: "border-[#00e676]/25 bg-[#00e676]/10 text-[#7dffb8]",
  blue: "border-[#0a8cff]/25 bg-[#0a8cff]/10 text-[#7cc4ff]",
};

const DEMO: AttentionItem[] = [
  { memberId: "demo-1", name: "Rahul Verma", phone: "9876543210", reason: "Absent for 5 days", actionLabel: "WhatsApp nudge", href: "/owner/attendance", tone: "amber", kind: "absent" },
  { memberId: "demo-2", name: "Amit Kumar", phone: "9988776655", reason: "₹2,500 dues · 12 days overdue", actionLabel: "Collect / Call", href: "/owner/billing", tone: "red", kind: "dues" },
  { memberId: "demo-3", name: "Neha Sahu", phone: "9090909090", reason: "Plan expires in 3 days (FRK-0004)", actionLabel: "Renewal offer", href: "/owner/billing", tone: "green", kind: "expiring" },
  { memberId: "demo-4", name: "Vikas Patel", phone: "9812300011", reason: "Plan expired 9 days ago (FRK-0007)", actionLabel: "Win-back", href: "/owner/messages", tone: "blue", kind: "expired" },
];

export default async function AttentionPage() {
  const user = await requirePermission("reports.view");

  let items = DEMO;
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    items = [];
    try {
      items = await getAttentionItems(user.gymId);
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        eyebrow="Owner workspace"
        title="Needs Attention"
        subtitle="Rules engine: 3+ days absent · dues 7+ days overdue · plan expiring in 5 days · expired plans. Every card has a 1-tap action."
      />

      <div className="grid grid-cols-4 gap-3">
        {(["absent", "dues", "expiring", "expired"] as const).map((kind) => (
          <div key={kind} className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-4 text-center">
            <p className="font-display text-2xl tabular-nums">{items.filter((i) => i.kind === kind).length}</p>
            <p className="mt-1 text-[10px] tracking-wide text-white/40 uppercase">{kind}</p>
          </div>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.12] bg-white/[0.015] px-6 py-16 text-center">
          <AlertTriangle className="mx-auto h-7 w-7 text-white/20" />
          <p className="mt-3 text-sm font-semibold text-white/55">Everything is sorted 🎉</p>
          <p className="mt-1 text-[11px] text-white/30">No member needs attention right now.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item, i) => (
            <li
              key={`${item.memberId}-${item.kind}-${i}`}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.07] bg-[#0a0e13] px-5 py-4"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-[12px] font-bold text-white/60">
                {item.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-white">{item.name}</p>
                <p className="truncate text-[11px] text-white/40">{item.reason}</p>
              </div>

              {item.phone && item.kind === "absent" && (
                <a
                  href={`https://wa.me/91${item.phone}?text=${encodeURIComponent(
                    `Hi ${item.name.split(" ")[0]}! We haven't seen you at the gym in a while. Come back today — THE FREAK GYM`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#00e676]/30 bg-[#00e676]/10 px-3 py-2 text-[11px] font-semibold text-[#7dffb8] transition hover:bg-[#00e676]/20"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                </a>
              )}
              {item.phone && item.kind === "dues" && (
                <a
                  href={`tel:${item.phone}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-semibold text-white/70 transition hover:text-white"
                >
                  <Phone className="h-3.5 w-3.5" /> Call
                </a>
              )}
              <Link
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold ${TONE[item.tone]}`}
              >
                {item.actionLabel} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {demo && (
        <p className="text-[10px] text-white/30">
          Demo items · the real rules-engine list will appear once DATABASE_URL is connected.
        </p>
      )}
    </div>
  );
}
