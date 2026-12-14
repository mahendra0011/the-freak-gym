import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listAuditLogs } from "@/lib/os/staff";
import { formatDateTimeIST } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, Table } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Audit Log" };

export default async function AuditPage() {
  const user = await requirePermission("audit.view");
  const rows = user.gymId && isDbConfigured() ? await listAuditLogs(user.gymId) : [];

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Audit Log"
        desc="Refunds, member edits, deletes aur staff actions ka trail. Har critical action server-side log hota hai."
      />
      <Panel title={`Recent activity (${rows.length})`}>
        {rows.length === 0 ? (
          <Empty title="Abhi koi activity nahi" hint="Member admission, payment ya settings change karne par entries aayengi." />
        ) : (
          <Table head={["When", "Action", "Entity", "Actor"]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2.5 text-os-secondary">{formatDateTimeIST(r.at)}</td>
                <td className="px-4 py-2.5 font-medium text-os-text">{r.action}</td>
                <td className="px-4 py-2.5 text-os-secondary">{r.entity}</td>
                <td className="px-4 py-2.5 text-os-secondary">{r.actorName ?? "system"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
