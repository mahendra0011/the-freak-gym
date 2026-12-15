import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listProgress } from "@/lib/os/insights";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Progress" };

export default async function ProgressPage() {
  const user = await requirePermission("reports.view");
  const rows = user.gymId && isDbConfigured() ? await listProgress(user.gymId) : [];
  const tracked = rows.filter((r) => r.latestWeight != null);
  const losers = rows.filter((r) => (r.changeKg ?? 0) < 0).length;
  const gainers = rows.filter((r) => (r.changeKg ?? 0) > 0).length;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Progress"
        desc="Member weight, waist and strength PR trends. Data is logged from the member app's progress page."
      />
      <StatGrid
        items={[
          { label: "Tracked members", value: tracked.length, hint: `${rows.length} total` },
          { label: "Lost weight", value: losers },
          { label: "Gained weight", value: gainers },
          { label: "Total PRs", value: rows.reduce((a, r) => a + r.prs, 0) },
        ]}
      />
      <Panel title={`Member progress (${rows.length})`}>
        {rows.length === 0 ? (
          <Empty title="No members yet" hint="After admission, get weights logged from the member app." />
        ) : (
          <Table head={["Member", "Start", "Latest", "Change", "Waist", "Last log", "PRs"]}>
            {rows.map((r) => (
              <tr key={r.memberId}>
                <td className="px-4 py-2.5 font-medium text-os-text">
                  {r.name} <span className="font-mono text-[10px] text-os-muted">{r.memberCode}</span>
                </td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{r.startWeight != null ? `${r.startWeight} kg` : "—"}</td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{r.latestWeight != null ? `${r.latestWeight} kg` : "—"}</td>
                <td className="px-4 py-2.5">
                  {r.changeKg == null ? (
                    <span className="text-os-muted">—</span>
                  ) : (
                    <Tag tone={r.changeKg < 0 ? "ok" : r.changeKg > 0 ? "warn" : "neutral"}>
                      {r.changeKg > 0 ? "+" : ""}{r.changeKg} kg
                    </Tag>
                  )}
                </td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{r.waist != null ? `${r.waist} cm` : "—"}</td>
                <td className="px-4 py-2.5 text-os-muted">{r.lastLogged ?? "never"}</td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{r.prs}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
