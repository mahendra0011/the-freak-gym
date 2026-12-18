import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listBatches, listMembers } from "@/lib/os/members";
import { listStaff } from "@/lib/os/staff";
import BatchForm from "@/components/os/owner/BatchForm";
import DeleteBatchButton from "@/components/os/owner/DeleteBatchButton";
import { Empty, ModuleHeader, Panel, Table } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Batches" };

export default async function BatchesPage() {
  const user = await requirePermission("members.view");
  const [batches, memberRows, staffRows] = user.gymId && isDbConfigured()
    ? await Promise.all([
        listBatches(user.gymId),
        listMembers(user.gymId),
        listStaff(user.gymId).catch(() => []),
      ])
    : [[], [], []];
  const trainers = staffRows.map((s) => ({ id: s.id, name: s.name ?? "Trainer" }));

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Batches"
        desc="Batch-wise member groups, timing slots and coach mapping. Assign members to a batch from the admission form."
      />
      <BatchForm trainers={trainers} />
      <Panel title={`Batches (${batches.length})`}>
        {batches.length === 0 ? (
          <Empty title="No batches yet" hint="Create your first batch above — morning, ladies-only, crossfit, etc." />
        ) : (
          <Table head={["Name", "Timing", "Trainer", "Members", "Action"]}>
            {batches.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-2.5 font-medium text-os-text">{b.name}</td>
                <td className="px-4 py-2.5 text-os-secondary">{b.timing ?? "—"}</td>
                <td className="px-4 py-2.5 text-os-secondary">{b.trainerName ?? "Unassigned"}</td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">
                  {memberRows.filter((m) => m.batchName === b.name).length}
                </td>
                <td className="px-4 py-2.5">
                  <DeleteBatchButton batchId={b.id} batchName={b.name} />
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
