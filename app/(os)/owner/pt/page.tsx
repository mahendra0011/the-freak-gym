import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listPtPacks } from "@/lib/os/classes";
import { listPlanRows } from "@/lib/os/plans";
import { formatDateIST, formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";
import PtSessionDoneButton from "@/components/os/owner/PtSessionDoneButton";

export const metadata: Metadata = { title: "Personal Training" };

export default async function PtPage() {
  const user = await requirePermission("training.assign");
  const [packs, allPlans] = user.gymId && isDbConfigured()
    ? await Promise.all([listPtPacks(user.gymId), listPlanRows(user.gymId).catch(() => [])])
    : [[], []];
  const ptPlans = allPlans.filter((p) => p.type === "pt" || p.name.toLowerCase().includes("pt"));
  const active = packs.filter((p) => p.balance > 0);
  const lowBalance = active.filter((p) => p.balance <= 2);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Personal Training"
        desc="PT plans catalog, active member PT packs, session balances and trainer load."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/plans" className="os-btn os-btn-secondary os-btn-sm">
              Manage plans
            </Link>
            <Link href="/owner/classes" className="os-btn os-btn-secondary os-btn-sm">
              Classes &amp; schedule
            </Link>
          </div>
        }
      />
      <StatGrid
        items={[
          { label: "PT plans", value: ptPlans.length },
          { label: "PT packs", value: packs.length },
          { label: "Active packs", value: active.length, hint: "balance > 0" },
          { label: "Low balance", value: lowBalance.length, hint: "≤ 2 sessions" },
        ]}
      />

      <Panel title={`PT plans (${ptPlans.length})`}>
        {ptPlans.length === 0 ? (
          <Empty title="No PT plans yet" hint="Create a PT plan from Plans & Pricing." />
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {ptPlans.map((pl) => {
              const months = Math.max(1, Math.round(pl.durationDays / 30));
              const perMonth = months > 1 ? Math.round(Number(pl.price) / months) : null;
              return (
                <div
                  key={pl.id}
                  className="rounded-xl border border-os-line bg-os-inset/50 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[14px] font-semibold text-os-text">{pl.name}</p>
                    <Tag tone={pl.active ? "ok" : "neutral"}>
                      {pl.durationDays >= 30 ? `${months} mo` : `${pl.durationDays}d`}
                    </Tag>
                  </div>
                  <p className="mt-2 text-xl font-bold text-os-accent tabular-nums">
                    {formatINR(Number(pl.price))}
                  </p>
                  {perMonth != null && (
                    <p className="mt-0.5 text-[11px] text-os-muted tabular-nums">
                      {formatINR(perMonth)} / month
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>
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
