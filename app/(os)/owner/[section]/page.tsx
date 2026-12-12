import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Construction } from "lucide-react";
import { requireStaff } from "@/lib/auth/session";

const SECTIONS: Record<string, { title: string; desc: string }> = {
  members: {
    title: "Members",
    desc: "Member list, admission form, profile, documents, batches aur import/export.",
  },
  attendance: {
    title: "Attendance",
    desc: "Dynamic QR check-in, reception gate screen, absent list aur heatmap.",
  },
  billing: {
    title: "Billing",
    desc: "Collect payment, GST invoice, dues aging aur cash book.",
  },
  plans: {
    title: "Plans",
    desc: "Membership plans, PT packs, add-on services aur coupons.",
  },
  classes: {
    title: "Classes / PT",
    desc: "Class schedule, slot booking, waitlist aur trainer calendar.",
  },
  leads: {
    title: "Leads",
    desc: "Enquiry pipeline, Hot/Warm/Cold tags aur follow-up reminders.",
  },
  messages: {
    title: "Messages",
    desc: "WhatsApp/SMS templates, bulk broadcast aur automation triggers.",
  },
  reports: {
    title: "Reports",
    desc: "Collection, admission, retention, heatmap, P&L aur GST reports.",
  },
  expenses: {
    title: "Expenses",
    desc: "Expense log, recurring entries aur P&L.",
  },
  inventory: {
    title: "Inventory",
    desc: "Equipment register, lockers, supplement POS aur purchases.",
  },
  staff: {
    title: "Staff",
    desc: "Staff accounts, RBAC permissions, shifts aur payroll.",
  },
  settings: {
    title: "Settings",
    desc: "Gym profile, branches, invoice templates, security aur integrations.",
  },
};

export default async function OwnerSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  await requireStaff();
  const { section } = await params;
  const meta = SECTIONS[section];
  if (!meta) notFound();

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex items-center gap-2 text-[11px] text-white/35">
        <Link href="/owner" className="inline-flex items-center gap-1 hover:text-white/70">
          <ArrowLeft className="h-3 w-3" /> Dashboard
        </Link>
        <span>/</span>
        <span className="text-white/60">{meta.title}</span>
      </div>

      <h1 className="mt-3 font-display text-3xl uppercase sm:text-4xl">{meta.title}</h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/45">{meta.desc}</p>

      <div className="mt-8 flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.12] bg-white/[0.015] p-8 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#0a8cff]/25 bg-[#0a8cff]/10">
          <Construction className="h-5 w-5 text-[#0a8cff]" />
        </span>
        <p className="mt-4 font-display text-xl uppercase text-white/80">
          Module in progress
        </p>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-white/35">
          FREAK OS ka ye module P1 roadmap me hai. Backend (DB + API) ready hai,
          UI step-by-step build ho raha hai.
        </p>
        <Link
          href="/owner"
          className="mt-5 rounded-lg border border-white/10 px-4 py-2 text-[11px] font-semibold text-white/60 transition hover:border-[#0a8cff]/40 hover:text-white"
        >
          Wapas dashboard par
        </Link>
      </div>
    </div>
  );
}
