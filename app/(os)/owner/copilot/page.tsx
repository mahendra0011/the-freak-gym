import type { Metadata } from "next";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requireStaff } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getReports } from "@/lib/os/reports";
import { getRetentionStats } from "@/lib/os/insights";
import { formatINR } from "@/lib/os/format";
import CopilotChat from "@/components/os/owner/CopilotChat";
import { ModuleHeader, StatGrid } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "AI Copilot" };

export default async function CopilotPage() {
  const user = await requireStaff();
  const perms = await currentPermissions(user);
  // Copilot API khud reports.revenue maangta hai - page bhi wahi respect kare.
  const canRevenue = hasPermission({ role: user.role, perms }, "reports.revenue");
  const configured = Boolean(process.env.GEMINI_API_KEY);
  let stats: { label: string; value: string | number; hint?: string }[] = [];

  if (user.gymId && isDbConfigured()) {
    const [reports, retention] = await Promise.all([getReports(user.gymId), getRetentionStats(user.gymId)]);
    stats = [
      ...(canRevenue
        ? [
            { label: "Collection (month)", value: formatINR(reports.collectionMonth) },
            { label: "Profit (month)", value: formatINR(reports.profitMonth) },
          ]
        : []),
      { label: "Active members", value: reports.activeMembers, hint: `${reports.newJoinsMonth} new this month` },
      { label: "Retention", value: retention.retentionRate != null ? `${retention.retentionRate}%` : "—" },
    ];
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <ModuleHeader
        title="AI Copilot"
        desc="Ask about your gym's live numbers — collection, dues, churn and growth. The AI only receives server-side aggregate data."
      />
      {stats.length > 0 && <StatGrid items={stats} />}
      {!canRevenue ? (
        <div className="rounded-2xl border border-os-warning/30 bg-os-warning-soft px-4 py-3 text-[12px] text-os-warning">
          Copilot revenue reports ke liye hai - aapke paas `reports.revenue` permission nahi hai. Owner se permission maangein.
        </div>
      ) : !configured ? (
        <div className="rounded-2xl border border-os-warning/30 bg-os-warning-soft px-4 py-3 text-[12px] text-os-warning">
          GEMINI_API_KEY is not set in the environment. The copilot cannot answer until it is.
        </div>
      ) : (
        <CopilotChat />
      )}
    </div>
  );
}
