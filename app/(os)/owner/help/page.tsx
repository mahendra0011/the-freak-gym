import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/session";
import { ModuleHeader, Panel } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Help" };

const GUIDES = [
  { title: "Member admission", desc: "New Admission → details, plan, batch, PAR-Q → save. Member ID is auto-generated (FRK-####).", href: "/owner/members/new" },
  { title: "Daily attendance", desc: "Open the Gate Screen → scan member QR → allow/warn/deny. Manual check-in is also possible.", href: "/owner/attendance/gate" },
  { title: "Payment collect", desc: "Billing → member select → amount, mode → receipt + GST invoice PDF.", href: "/owner/billing" },
  { title: "Create a diet plan", desc: "Diet Plans → member select → generate → review → approve. Allergy hard-block is automatic.", href: "/owner/diet" },
  { title: "Onboarding a member", desc: "Member app → Onboarding (4 steps) → goals, allergies, equipment save.", href: "/member/onboarding" },
  { title: "Recover dues", desc: "Dues page → aging buckets → WhatsApp reminder or collect from billing.", href: "/owner/dues" },
  { title: "Churn rescue", desc: "Churn Risk → high risk list → WhatsApp win-back message.", href: "/owner/churn" },
  { title: "Reports & GST", desc: "Reports → collection, P&L, retention, GST CSV export.", href: "/owner/reports" },
];

export default async function HelpPage() {
  await requireStaff();
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <ModuleHeader
        title="Help & Support"
        desc="Short guides for common workflows. Follow the guide if a module feels stuck."
      />
      <Panel title="Quick guides">
        <div className="divide-y divide-os-line/70">
          {GUIDES.map((g) => (
            <Link key={g.title} href={g.href} className="block px-4 py-3 transition hover:bg-os-raised/60">
              <p className="text-[13px] font-semibold text-os-text">{g.title}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-os-muted">{g.desc}</p>
            </Link>
          ))}
        </div>
      </Panel>
      <Panel title="Shortcuts">
        <div className="grid gap-2 p-4 text-[11.5px] text-os-secondary sm:grid-cols-2">
          <p><kbd className="rounded border border-os-line bg-os-raised px-1.5 py-0.5 font-mono text-[10px]">Ctrl K</kbd> — command palette</p>
          <p><kbd className="rounded border border-os-line bg-os-raised px-1.5 py-0.5 font-mono text-[10px]">Esc</kbd> — close dialog / drawer</p>
        </div>
      </Panel>
      <p className="text-[11px] text-os-muted">
        Support: contact your gym owner. For technical issues, report with the audit log.
      </p>
    </div>
  );
}
