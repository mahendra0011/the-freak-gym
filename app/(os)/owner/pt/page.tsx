import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listPtPacks } from "@/lib/os/classes";
import { formatDateIST } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";
import PtSessionDoneButton from "@/components/os/owner/PtSessionDoneButton";

export const metadata: Metadata = { title: "Personal Training" };

export default async function PtPage() {
  const user = await requirePermission("training.assign");
  const packs = user.gymId && isDbConfigured() ? await listPtPacks(user.gymId) : [];
  const active = packs.filter((p) => p.balance > 0);
  const lowBalance = active.filter((p) => p.balance <= 2);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Personal Training"
        desc="PT packs, session balances and trainer load. Completing a session reduces the balance automatically."
        action={
          <Link href="/owner/classes" className="os-btn os-btn-secondary os-btn-sm">
            Classes & schedule
          </Link>
        }
      />
      <StatGrid
        items={[
          { label: "PT packs", value: packs.length },
          { label: "Active", value: active.length, hint: "balance > 0" },
          { label: "Low balance", value: lowBalance.length, hint: "≤ 2 sessions" },
          { label: "Sessions used", value: packs.reduce((a, p) => a + p.used, 0) },
        ]}
      />
      <Panel title={`PT packs (${packs.length})`}>
        {packs.length === 0 ? (
          <Empty title="No PT packs yet" hint="Assign a PT pack from the member profile — schedule sessions from the Classes page." />
        ) : (
          <Table head={["Member", "Trainer", "Total", "Used", "Balance", "Expiry", "Action"]}>
            {packs.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2.5 font-medium text-os-text">{p.memberName}</td>
                <td className="px-4 py-2.5 text-os-secondary">{p.trainerName ?? "Unassigned"}</td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{p.total}</td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{p.used}</td>
                <td className="px-4 py-2.5">
                  <Tag tone={p.balance <= 2 ? "warn" : "ok"}>{p.balance} left</Tag>
                </td>
                <td className="px-4 py-2.5 text-os-secondary">{p.expiry ? formatDateIST(p.expiry) : "—"}</td>
                <td className="px-4 py-2.5">
                  {p.balance > 0 ? (
                    <PtSessionDoneButton packId={p.id} />
                  ) : (
                    <span className="text-[11px] text-os-muted">Exhausted</span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
