import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listExercises, listMemberCoaching } from "@/lib/os/coaching";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";
import ProgramAssignControl from "@/components/os/owner/ProgramAssignControl";

export const metadata: Metadata = { title: "Workout Plans" };

export default async function WorkoutsPage() {
  const user = await requirePermission("training.assign");
  const [members, exercises] = user.gymId && isDbConfigured()
    ? await Promise.all([listMemberCoaching(user.gymId), listExercises(user.gymId)])
    : [[], []];

  const withGoal = members.filter((m) => m.goal);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Workout Plans"
        desc="Assign a signature program per member, or leave it on the goal-based split (days/week + equipment from onboarding). The assigned split drives the member's daily workout."
        action={
          <Link href="/owner/exercises" className="os-btn os-btn-secondary os-btn-sm">
            Exercise Library
          </Link>
        }
      />
      <StatGrid
        items={[
          { label: "Exercise library", value: exercises.length, hint: "Seeded movements" },
          { label: "Members with goals", value: withGoal.length, hint: `${members.length} total` },
          { label: "Equipment types", value: new Set(exercises.map((e) => e.equipment)).size },
          { label: "Muscle groups", value: new Set(exercises.map((e) => e.musclePrimary)).size },
        ]}
      />
      <Panel title={`Member programs (${members.length})`}>
        {members.length === 0 ? (
          <Empty title="No members yet" hint="Admit a member first — their goal/equipment will be set then." />
        ) : (
          <Table head={["Member", "Goal", "Daily target", "Plan status", "Assigned program", ""]}>
            {members.map((m) => (
              <tr key={m.memberId}>
                <td className="px-4 py-2.5 font-medium text-os-text">
                  {m.memberName} <span className="font-mono text-[10px] text-os-muted">{m.memberCode}</span>
                </td>
                <td className="px-4 py-2.5 text-os-secondary">{m.goal ?? "—"}</td>
                <td className="px-4 py-2.5 text-os-secondary">{m.calories ? `${m.calories} kcal` : "Onboarding pending"}</td>
                <td className="px-4 py-2.5">
                  {m.planStatus ? (
                    <Tag tone={m.planStatus === "approved" ? "ok" : m.planStatus === "draft" ? "warn" : "bad"}>{m.planStatus}</Tag>
                  ) : (
                    <Tag>no plan</Tag>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  <ProgramAssignControl memberId={m.memberId} activeProgramId={m.activeProgram} />
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Link href={`/owner/members/${m.memberId}`} className="text-[11.5px] font-semibold text-os-accent hover:underline">
                    Open profile →
                  </Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
