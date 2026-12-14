import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listExercises } from "@/lib/os/coaching";
import { Empty, ModuleHeader, Panel, Table } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Form Checks" };

export default async function FormChecksPage() {
  const user = await requirePermission("training.assign");
  const rows = user.gymId && isDbConfigured() ? await listExercises(user.gymId) : [];
  const withCues = rows.filter((r) => r.instructions || r.videoUrl);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Form Checks"
        desc="Exercise-wise coaching cues. Member video review ke liye member Messages/Chat me clip bhejta hai; trainer cues yahan se copy kar sakta hai."
        action={
          <Link href="/owner/messages" className="os-btn os-btn-secondary os-btn-sm">
            Open Messages
          </Link>
        }
      />
      <Panel title={`Form cue library (${withCues.length}/${rows.length})`}>
        {rows.length === 0 ? (
          <Empty title="Exercise library khali hai" hint="Pehle exercise seed karo, phir cues add honge." />
        ) : (
          <Table head={["Exercise", "Muscle", "Cue / instructions", "Video"]}>
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2.5 font-medium text-os-text">{e.name}</td>
                <td className="px-4 py-2.5 capitalize text-os-secondary">{e.musclePrimary}</td>
                <td className="max-w-[420px] px-4 py-2.5 text-[11.5px] text-os-secondary">
                  {e.instructions ?? "Cue pending — exercise library me instructions add karo."}
                </td>
                <td className="px-4 py-2.5 text-[11px]">
                  {e.videoUrl ? (
                    <a href={e.videoUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-os-accent hover:underline">
                      Watch →
                    </a>
                  ) : (
                    <span className="text-os-muted">—</span>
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
