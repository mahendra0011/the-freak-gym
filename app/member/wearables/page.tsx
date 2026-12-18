import type { Metadata } from "next";
import { Activity, BedDouble, Footprints, HeartPulse, Flame } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { listHealthSamples, summarizeHealth } from "@/lib/os/wearables";
import { listWearableConnections } from "@/lib/os/wellness";
import WearableImportPanel from "@/components/os/member/WearableImportPanel";
import WearableProviders from "@/components/os/member/WearableProviders";
import JoinGymCard from "@/components/os/member/JoinGymCard";

export const metadata: Metadata = { title: "Wearables" };

export default async function MemberWearablesPage() {
  const user = await requireUser();
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Wearables</h1>
        <p className="text-[12px] text-os-muted">Health data will appear once the database is configured.</p>
        <JoinGymCard />
      </div>
    );
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-os-text">Wearables</h1>
        <p className="text-[12px] text-os-muted">Join with your gym code first.</p>
        <JoinGymCard />
      </div>
    );
  }

  const [rows, connections] = await Promise.all([
    listHealthSamples(user.gymId, memberId, 30).catch(() => []),
    listWearableConnections(user.gymId, memberId).catch(() => []),
  ]);
  const summary = summarizeHealth(rows);
  const maxSteps = Math.max(1, ...rows.map((r) => r.steps ?? 0));

  const stats = [
    { label: "Avg steps", value: summary.avgSteps != null ? summary.avgSteps.toLocaleString("en-IN") : "-", icon: Footprints },
    { label: "Avg sleep", value: summary.avgSleep != null ? `${summary.avgSleep} h` : "-", icon: BedDouble },
    { label: "Resting HR", value: summary.avgRestingHr != null ? `${summary.avgRestingHr} bpm` : "-", icon: HeartPulse },
    { label: "Active kcal (30d)", value: summary.totalActiveKcal != null ? summary.totalActiveKcal.toLocaleString("en-IN") : "-", icon: Flame },
  ];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Health sync</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-os-text">Wearables</h1>
        <p className="mt-1 text-[12px] text-os-muted">
          Connect your watch or phone and import steps, sleep and heart rate - it powers your recovery score, streak and the 10K Steps
          Challenge.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-os-line bg-os-surface p-4">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-os-muted">
              <s.icon className="h-3.5 w-3.5 text-os-accent" /> {s.label}
            </div>
            <p className="mt-2 text-[20px] font-semibold tabular-nums text-os-text">{s.value}</p>
          </div>
        ))}
      </div>

      <WearableProviders connections={connections} />

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="flex items-center gap-2 text-[13px] font-semibold text-os-text">
          <Activity className="h-4 w-4 text-os-accent" /> Daily manual entry
        </h2>
        <p className="mb-3 mt-0.5 text-[11px] text-os-muted">
          No watch handy? Enter today&apos;s steps, sleep or resting heart rate manually.
        </p>
        <WearableImportPanel />
      </section>

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Steps - last 30 days</h2>
        {rows.length === 0 ? (
          <p className="mt-2 text-[11.5px] text-os-muted">No health data yet. Import your first day.</p>
        ) : (
          <>
            <div className="mt-3 flex h-32 items-end gap-1">
              {rows.map((r) => (
                <div key={r.date} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className="min-h-1 w-full rounded-t bg-os-accent/70"
                    style={{ height: `${Math.max(4, ((r.steps ?? 0) / maxSteps) * 100)}%` }}
                    title={`${r.date}: ${r.steps ?? 0} steps`}
                  />
                  <span className="text-[8px] text-os-muted">{r.date.slice(5)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 max-h-56 divide-y divide-os-line/70 overflow-y-auto">
              {[...rows].reverse().map((r) => (
                <div key={r.date} className="flex items-center justify-between py-1.5 text-[11.5px]">
                  <span className="text-os-muted">{r.date}</span>
                  <span className="tabular-nums text-os-secondary">
                    {r.steps != null ? `${r.steps.toLocaleString("en-IN")} steps` : "- steps"}
                    {r.sleepHours != null ? ` | ${r.sleepHours}h sleep` : ""}
                    {r.restingHr != null ? ` | ${r.restingHr} bpm` : ""}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
