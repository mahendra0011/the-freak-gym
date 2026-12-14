import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listReferrals } from "@/lib/os/insights";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Referrals" };

export default async function ReferralsPage() {
  const user = await requirePermission("crm.manage");
  const rows = user.gymId && isDbConfigured() ? await listReferrals(user.gymId) : [];
  const converted = rows.filter((r) => r.status === "joined" || r.status === "rewarded").length;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Referrals"
        desc="Member-to-member referral tracking. Set referredBy on the admission form — entries appear here automatically."
      />
      <StatGrid
        items={[
          { label: "Total referrals", value: rows.length },
          { label: "Converted", value: converted },
          { label: "Pending", value: rows.filter((r) => r.status === "pending").length },
          { label: "Conversion", value: rows.length ? `${Math.round((converted / rows.length) * 100)}%` : "—" },
        ]}
      />
      <Panel title={`Referral history (${rows.length})`}>
        {rows.length === 0 ? (
          <Empty title="No referrals yet" hint="A record is created here when a referrer is selected on a new admission." />
        ) : (
          <Table head={["Referrer", "Referred", "Status", "Reward", "Date"]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2.5 text-os-text">
                  {r.referrerName} <span className="font-mono text-[10px] text-os-muted">{r.referrerCode}</span>
                </td>
                <td className="px-4 py-2.5 text-os-text">
                  {r.referredName} <span className="font-mono text-[10px] text-os-muted">{r.referredCode}</span>
                </td>
                <td className="px-4 py-2.5">
                  <Tag tone={r.status === "joined" || r.status === "rewarded" ? "ok" : "warn"}>{r.status}</Tag>
                </td>
                <td className="px-4 py-2.5 text-os-secondary">{r.reward ?? "—"}</td>
                <td className="px-4 py-2.5 text-os-muted">{r.createdAt.slice(0, 10)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
