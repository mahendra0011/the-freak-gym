import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { getAdaptiveTdee, getCoaching, listMemberBodyMetrics } from "@/lib/os/coaching";
import MetricPanel from "@/components/os/member/MetricPanel";
import { DeleteMetricButton } from "@/components/os/member/DeleteButtons";
import AdaptiveTdeeCard from "@/components/os/member/AdaptiveTdeeCard";
import JoinGymCard from "@/components/os/member/JoinGymCard";

export const metadata: Metadata = { title: "Progress" };

export default async function MemberProgressPage() {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return <div className="space-y-4"><h1 className="text-2xl font-semibold text-os-text">Progress</h1><JoinGymCard /></div>;
  }
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return <div className="space-y-4"><h1 className="text-2xl font-semibold text-os-text">Progress</h1><p className="text-[12px] text-os-muted">Join the gym first.</p><JoinGymCard /></div>;
  }

  const [coaching, metrics, adaptive] = await Promise.all([
    getCoaching(user.gymId, memberId),
    listMemberBodyMetrics(user.gymId, memberId),
    getAdaptiveTdee(user.gymId, memberId).catch(() => null),
  ]);

  const units = (user.unitsJson ?? {}) as { weight?: string };
  const useLb = units.weight === "lb";
  const wUnit = useLb ? "lb" : "kg";
  const toDisplay = (kg: number) => (useLb ? Math.round(kg * 2.20462 * 10) / 10 : Math.round(kg * 10) / 10);

  const weighted = metrics.filter((m) => m.weightKg != null);
  const firstW = weighted[0]?.weightKg != null ? Number(weighted[0].weightKg) : null;
  const latestW = weighted[weighted.length - 1]?.weightKg != null ? Number(weighted[weighted.length - 1].weightKg) : null;
  const change = firstW != null && latestW != null ? Math.round((latestW - firstW) * 10) / 10 : null;
  const targetW = coaching.goal?.targetWeight != null ? Number(coaching.goal.targetWeight) : null;
  const latestWaist = [...metrics].reverse().find((m) => m.waistCm != null)?.waistCm ?? null;
  const maxW = Math.max(...weighted.map((m) => Number(m.weightKg)), 1);
  const minW = Math.min(...weighted.map((m) => Number(m.weightKg)), 0);
  const span = Math.max(1, maxW - minW);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Tracking</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Progress</h1>
        <p className="mt-1 text-[12px] text-os-muted">
          {coaching.goal?.goal ? `Goal: ${coaching.goal.goal.replace(/_/g, " ")}` : "Set your goal in onboarding"}
          {targetW ? ` · target ${toDisplay(targetW)} ${wUnit}` : ""}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Current</p>
          <p className="mt-2 text-[22px] font-semibold text-os-text tabular-nums">{latestW != null ? `${toDisplay(latestW)} ${wUnit}` : "—"}</p>
        </div>
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Change</p>
          <p className={`mt-2 text-[22px] font-semibold tabular-nums ${change != null && change < 0 ? "text-os-success" : change != null && change > 0 ? "text-os-warning" : "text-os-text"}`}>
            {change != null ? `${change > 0 ? "+" : ""}${toDisplay(change)} ${wUnit}` : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Waist</p>
          <p className="mt-2 text-[22px] font-semibold text-os-text tabular-nums">{latestWaist != null ? `${Number(latestWaist)} cm` : "—"}</p>
        </div>
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Target</p>
          <p className="mt-2 text-[22px] font-semibold text-os-text tabular-nums">{targetW != null ? `${toDisplay(targetW)} ${wUnit}` : "—"}</p>
        </div>
      </div>

      {adaptive && (
        <AdaptiveTdeeCard result={adaptive.result} currentTarget={adaptive.currentTarget} />
      )}

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Log today</h2>
        <p className="mt-0.5 mb-3 text-[11px] text-os-muted">Measure your weight and waist first thing in the morning, then log it.</p>
        <MetricPanel />
      </section>

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Weight trend</h2>
        {weighted.length === 0 ? (
          <p className="mt-2 text-[11.5px] text-os-muted">Log your first weight — the graph will appear here.</p>
        ) : (
          <div className="mt-3 flex h-36 items-end gap-1.5">
            {weighted.slice(-24).map((m, i) => (
              <div key={`${m.date}-${i}`} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className="w-full rounded-t bg-os-accent/70"
                  style={{ height: `${Math.max(8, ((Number(m.weightKg) - minW) / span) * 100)}%` }}
                  title={`${m.date}: ${toDisplay(Number(m.weightKg))} ${wUnit}`}
                />
                <span className="text-[8px] text-os-muted">{m.date.slice(5)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-os-line bg-os-surface">
        <div className="border-b border-os-line px-4 py-3">
          <h2 className="text-[13px] font-semibold text-os-text">History</h2>
        </div>
        {metrics.length === 0 ? (
          <p className="px-4 py-6 text-center text-[11.5px] text-os-muted">No measurements yet.</p>
        ) : (
          <div className="max-h-72 divide-y divide-os-line/70 overflow-y-auto">
            {[...metrics].reverse().map((m, i) => (
              <div key={`${m.date}-${i}`} className="flex items-center justify-between px-4 py-2 text-[12px]">
                <span className="text-os-muted">{m.date}</span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums text-os-secondary">
                    {m.weightKg ? `${toDisplay(Number(m.weightKg))} ${wUnit}` : "—"}
                    {m.waistCm ? ` · waist ${Number(m.waistCm)} cm` : ""}
                  </span>
                  <DeleteMetricButton date={m.date} />
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
