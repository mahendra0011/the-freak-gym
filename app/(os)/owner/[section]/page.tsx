import { notFound } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Compass,
  Construction,
  Database,
  Layers,
  Sparkles,
} from "lucide-react";
import { requireStaff } from "@/lib/auth/session";

const SECTIONS: Record<string, { title: string; desc: string; soon: string[] }> = {
  members: {
    title: "Members",
    desc: "Member list, admission form, profile, documents, batches aur import/export.",
    soon: ["Bulk import/export", "Document vault", "Batch mapping"],
  },
  attendance: {
    title: "Attendance",
    desc: "Dynamic QR check-in, reception gate screen, absent list aur heatmap.",
    soon: ["QR check-in", "Absent list", "Heatmap"],
  },
  billing: {
    title: "Billing",
    desc: "Collect payment, GST invoice, dues aging aur cash book.",
    soon: ["GST invoices", "Dues aging", "Cash book"],
  },
  plans: {
    title: "Plans",
    desc: "Membership plans, PT packs, add-on services aur coupons.",
    soon: ["Plan builder", "PT packs", "Coupons"],
  },
  classes: {
    title: "Classes / PT",
    desc: "Class schedule, slot booking, waitlist aur trainer calendar.",
    soon: ["Slot booking", "Waitlist", "Trainer calendar"],
  },
  leads: {
    title: "Leads",
    desc: "Enquiry pipeline, Hot/Warm/Cold tags aur follow-up reminders.",
    soon: ["Pipeline stages", "Follow-up reminders", "Source report"],
  },
  messages: {
    title: "Messages",
    desc: "WhatsApp/SMS templates, bulk broadcast aur automation triggers.",
    soon: ["Template library", "Broadcast", "Automation"],
  },
  reports: {
    title: "Reports",
    desc: "Collection, admission, retention, heatmap, P&L aur GST reports.",
    soon: ["P&L", "Retention", "GST summary"],
  },
  expenses: {
    title: "Expenses",
    desc: "Expense log, recurring entries aur P&L.",
    soon: ["Recurring entries", "Vendor ledger", "P&L"],
  },
  inventory: {
    title: "Inventory",
    desc: "Equipment register, lockers, supplement POS aur purchases.",
    soon: ["POS", "Purchase orders", "Locker map"],
  },
  staff: {
    title: "Staff",
    desc: "Staff accounts, RBAC permissions, shifts aur payroll.",
    soon: ["RBAC", "Shifts", "Payroll"],
  },
  settings: {
    title: "Settings",
    desc: "Gym profile, branches, invoice templates, security aur integrations.",
    soon: ["Branches", "Invoice template", "Security"],
  },
  approvals: {
    title: "Approvals",
    desc: "Refunds, leave, discount aur edit requests — one queue me approve/reject.",
    soon: ["Refund approvals", "Discount requests", "Leave"],
  },
  batches: {
    title: "Batches",
    desc: "Batch-wise member groups, timing slots aur capacity planning.",
    soon: ["Capacity planner", "Slot timing", "Coach mapping"],
  },
  pt: {
    title: "Personal Training",
    desc: "PT packs, trainer assignment, session balance aur renewals.",
    soon: ["Session balance", "Renewals", "Trainer load"],
  },
  equipment: {
    title: "Equipment",
    desc: "Machine register, maintenance schedule aur AMC reminders.",
    soon: ["Service schedule", "AMC reminders", "Warranty"],
  },
  lockers: {
    title: "Lockers",
    desc: "Locker allotment, availability map aur deposit tracking.",
    soon: ["Allotment", "Deposits", "Availability map"],
  },
  dues: {
    title: "Dues",
    desc: "Overdue fees, aging buckets aur one-tap reminder bhejo.",
    soon: ["Aging buckets", "Reminders", "Collect link"],
  },
  "cash-book": {
    title: "Cash Book",
    desc: "Daily cash in/out, counter closing aur shortfall notes.",
    soon: ["Day closing", "Shortfall notes", "Export"],
  },
  suppliers: {
    title: "Suppliers",
    desc: "Vendors, purchase orders aur payable ledger.",
    soon: ["Vendor list", "Payables", "PO history"],
  },
  diet: {
    title: "Diet Plans",
    desc: "Calorie/macro targets, meal templates aur client-wise plans.",
    soon: ["Macro targets", "Meal templates", "Client plans"],
  },
  workouts: {
    title: "Workout Plans",
    desc: "Split templates, progressive overload aur assigned programs.",
    soon: ["Split templates", "Progression", "Assignments"],
  },
  exercises: {
    title: "Exercise Library",
    desc: "Exercise demos, muscle groups, cues aur substitutions.",
    soon: ["Demo videos", "Muscle tags", "Substitutions"],
  },
  foods: {
    title: "Food Database",
    desc: "Indian food items with calories, protein, carbs aur fat.",
    soon: ["Indian foods", "Macro data", "Portions"],
  },
  "form-checks": {
    title: "Form Checks",
    desc: "Member form videos, trainer review aur cue feedback.",
    soon: ["Video review", "Cue notes", "Rating"],
  },
  campaigns: {
    title: "Campaigns",
    desc: "Festival offers, win-back journeys aur broadcast scheduling.",
    soon: ["Scheduling", "Win-back", "Festival offers"],
  },
  referrals: {
    title: "Referrals",
    desc: "Referral codes, reward credits aur top referrer leaderboard.",
    soon: ["Codes", "Reward credits", "Leaderboard"],
  },
  challenges: {
    title: "Challenges",
    desc: "30-day transformation, step wars aur gym leaderboards.",
    soon: ["30-day challenge", "Boards", "Rewards"],
  },
  website: {
    title: "Website",
    desc: "Landing content, offers, gallery aur SEO controls.",
    soon: ["Content blocks", "Gallery", "SEO"],
  },
  progress: {
    title: "Progress",
    desc: "Weight, measurements, photos aur strength PR trends.",
    soon: ["Weight trend", "Measurements", "PR board"],
  },
  retention: {
    title: "Retention",
    desc: "Renewal rate, engagement score aur at-risk save plays.",
    soon: ["Renewal rate", "Engagement", "Save plays"],
  },
  churn: {
    title: "Churn Risk",
    desc: "Inactive members, low-visit flags aur win-back queue.",
    soon: ["Inactive flags", "Risk score", "Win-back queue"],
  },
  copilot: {
    title: "AI Copilot",
    desc: "Puchho apne gym ke numbers se — collection, churn aur growth insights.",
    soon: ["Ask in Hinglish", "Live numbers", "Suggestions"],
  },
  integrations: {
    title: "Integrations",
    desc: "WhatsApp, SMS, Razorpay aur accounting connectors.",
    soon: ["WhatsApp", "SMS", "Razorpay"],
  },
  audit: {
    title: "Audit Log",
    desc: "Who changed what, refunds, deletes aur login history.",
    soon: ["Activity trail", "Refund log", "Login history"],
  },
  help: {
    title: "Help & Support",
    desc: "Guides, keyboard shortcuts, raise ticket aur contact support.",
    soon: ["Guides", "Shortcuts", "Raise ticket"],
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
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <Link
          href="/owner"
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-os-muted transition hover:text-os-text"
        >
          <ArrowLeft className="h-3 w-3" /> Dashboard
        </Link>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.18em] text-os-muted uppercase">
              <span className="h-1 w-1 rounded-full bg-os-accent" />
              FREAK OS module
            </p>
            <h1 className="mt-2 text-[26px] leading-[1.1] font-semibold tracking-[-0.025em] text-os-text sm:text-[32px]">
              {meta.title}
            </h1>
            <p className="mt-1.5 max-w-xl text-[12.5px] leading-relaxed text-os-muted">
              {meta.desc}
            </p>
          </div>
          <span className="os-badge os-badge-warning os-badge-dot">In build</span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {meta.soon.map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-os-line bg-os-surface p-4"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-os-line bg-os-raised text-os-accent">
              <Sparkles className="h-4 w-4" />
            </span>
            <p className="mt-3 text-[13px] font-semibold text-os-text">{item}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-os-muted">
              Backend ready · UI is next on the roadmap.
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-os-line bg-os-surface">
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-os-line bg-os-raised">
            <Construction className="h-6 w-6 text-os-accent" />
            <span className="absolute inset-0 rounded-2xl ring-1 ring-os-accent/20" />
          </span>
          <p className="mt-4 text-[15px] font-semibold tracking-[-0.01em] text-os-text">
            Ye module abhi ban raha hai
          </p>
          <p className="mt-1.5 max-w-sm text-[12px] leading-relaxed text-os-muted">
            DB schema, permissions aur APIs ready hain. UI step-by-step ship ho rahi
            hai — data yahan connect karte hi live dikhega.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <Link href="/owner" className="os-btn os-btn-secondary os-btn-sm">
              <Compass className="h-3.5 w-3.5" /> Dashboard
            </Link>
            <Link href="/owner/integrations" className="os-btn os-btn-ghost os-btn-sm">
              <Database className="h-3.5 w-3.5" /> Integrations
            </Link>
            <Link href="/owner/help" className="os-btn os-btn-ghost os-btn-sm">
              <Layers className="h-3.5 w-3.5" /> Request priority
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
