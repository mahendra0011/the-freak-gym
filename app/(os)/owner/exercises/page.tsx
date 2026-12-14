import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listExercises } from "@/lib/os/coaching";
import { Empty, ModuleHeader, Panel, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Exercise Library" };

export default async function ExercisesPage({
  searchParams,
}: {
  searchParams: Promise<{ muscle?: string }>;
}) {
  const user = await requirePermission("training.assign");
  const { muscle } = await searchParams;
  const all = user.gymId && isDbConfigured() ? await listExercises(user.gymId) : [];
  const muscles = Array.from(new Set(all.map((e) => e.musclePrimary))).sort();
  const rows = muscle ? all.filter((e) => e.musclePrimary === muscle) : all;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Exercise Library"
        desc={`${all.length} movements, muscle group aur equipment ke saath. Workout generator inhi se split banata hai.`}
      />
      <div className="flex flex-wrap gap-2">
        <a href="/owner/exercises" className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${!muscle ? "border-os-accent bg-os-accent-soft text-os-accent" : "border-os-line bg-os-surface text-os-secondary"}`}>
          All ({all.length})
        </a>
        {muscles.map((m) => (
          <a
            key={m}
            href={`/owner/exercises?muscle=${encodeURIComponent(m)}`}
            className={`rounded-full border px-3 py-1 text-[11px] font-semibold capitalize ${muscle === m ? "border-os-accent bg-os-accent-soft text-os-accent" : "border-os-line bg-os-surface text-os-secondary"}`}
          >
            {m}
          </a>
        ))}
      </div>
      <Panel title={muscle ? `${muscle} exercises (${rows.length})` : `All exercises (${rows.length})`}>
        {rows.length === 0 ? (
          <Empty title="Koi exercise nahi mila" hint="Seed data load karne ke liye `npm run db:seed` ya kisi member ka coaching page kholo." />
        ) : (
          <Table head={["Exercise", "Primary", "Secondary", "Equipment", "Level"]}>
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2.5 font-medium text-os-text">{e.name}</td>
                <td className="px-4 py-2.5 capitalize text-os-secondary">{e.musclePrimary}</td>
                <td className="px-4 py-2.5 capitalize text-os-muted">{e.muscleSecondary ?? "—"}</td>
                <td className="px-4 py-2.5">
                  <Tag>{e.equipment}</Tag>
                </td>
                <td className="px-4 py-2.5 capitalize text-os-secondary">{e.difficulty}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
