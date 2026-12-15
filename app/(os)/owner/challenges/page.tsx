import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listAttendanceLeaders } from "@/lib/os/insights";
import { listChallenges } from "@/lib/os/challenges";
import ChallengeManager from "@/components/os/owner/ChallengeManager";
import { Empty, ModuleHeader, Panel, StatGrid, Table } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Challenges" };

export default async function ChallengesPage() {
  const user = await requirePermission("crm.manage");
  const [rows, customChallenges] =
    user.gymId && isDbConfigured()
      ? await Promise.all([
          listAttendanceLeaders(user.gymId, 30),
          listChallenges(user.gymId).catch(() => []),
        ])
      : [[], []];
  const totalVisits = rows.reduce((a, r) => a + r.visits, 0);
  const totalPrs = rows.reduce((a, r) => a + r.prs, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Challenges"
        desc="30-day consistency leaderboard — built automatically from visits and PRs. Broadcast the winner from the Messages page."
      />
      <ChallengeManager challenges={customChallenges} />

      <StatGrid
        items={[
          { label: "Participants", value: rows.length, hint: "last 30 days" },
          { label: "Total visits", value: totalVisits },
          { label: "Total PRs", value: totalPrs },
          { label: "Top visits", value: rows[0]?.visits ?? 0 },
        ]}
      />
      <Panel title="30-day leaderboard">
        {rows.length === 0 ? (
          <Empty title="Leaderboard is empty" hint="Rankings build automatically once members check in." />
        ) : (
          <Table head={["#", "Member", "Visits", "PRs"]}>
            {rows.map((r, i) => (
              <tr key={r.memberId}>
                <td className="px-4 py-2.5 font-mono text-[11px] text-os-muted">{String(i + 1).padStart(2, "0")}</td>
                <td className="px-4 py-2.5 font-medium text-os-text">
                  {r.name} <span className="font-mono text-[10px] text-os-muted">{r.memberCode}</span>
                </td>
                <td className="px-4 py-2.5 font-semibold text-os-text tabular-nums">{r.visits}</td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{r.prs}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
