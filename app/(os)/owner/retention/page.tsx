import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getRetentionStats } from "@/lib/os/insights";
import { formatDateIST } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Retention" };

export default async function RetentionPage() {
  const user = await requirePermission("reports.view");
  const stats = user.gymId && isDbConfigured()
    ? await getRetentionStats(user.gymId)
    : { active: 0, expired: 0, trial: 0, total: 0, expiring30: 0, retentionRate: null, avgVisits30: 0, renewals: [] };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Retention"
        desc="Renewal rate, engagement aur at-risk save plays. Neeche 30 din me expire hone wale plans ki list hai."
      />
      <StatGrid
        items={[
          { label: "Retention rate", value: stats.retentionRate != null ? `${stats.retentionRate}%` : "—", hint: "active ÷ (active + expired)" },
          { label: "Active members", value: stats.active, hint: `${stats.total} total` },
          { label: "Expiring in 30d", value: stats.expiring30 },
          { label: "Avg visits / member", value: stats.avgVisits30, hint: "last 30 days" },
        ]}
      />
      <Panel title={`Renewals due (${stats.renewals.length})`}>
        {stats.renewals.length === 0 ? (
          <Empty title="Koi renewal due nahi" hint="Agle 30 din me koi active plan expire nahi ho raha." />
        ) : (
          <Table head={["Member", "Plan end", "Days left"]}>
            {stats.renewals.map((r) => (
              <tr key={r.memberId}>
                <td className="px-4 py-2.5 font-medium text-os-text">{r.name}</td>
                <td className="px-4 py-2.5 text-os-secondary">{formatDateIST(r.planEnd)}</td>
                <td className="px-4 py-2.5">
                  <Tag tone={r.daysLeft <= 3 ? "bad" : r.daysLeft <= 7 ? "warn" : "neutral"}>{r.daysLeft} days</Tag>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
