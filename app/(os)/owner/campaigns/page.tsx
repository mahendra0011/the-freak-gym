import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listMessageLogs, listTemplates } from "@/lib/os/messages";
import CampaignWizard from "@/components/os/owner/CampaignWizard";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Campaigns" };

export default async function CampaignsPage() {
  const user = await requirePermission("crm.manage");
  const [templates, logs] = user.gymId && isDbConfigured()
    ? await Promise.all([listTemplates(user.gymId), listMessageLogs(user.gymId)])
    : [[], []];

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Campaigns"
        desc="Festival offers, win-back and renewal broadcasts. Pick a template and audience — messages queue instantly and respect quiet hours."
        action={
          <Link href="/owner/messages" className="os-btn os-btn-primary os-btn-sm">
            Open Messages
          </Link>
        }
      />
      <CampaignWizard templates={templates.map((t) => ({ id: t.id, name: t.name, channel: t.channel }))} />

      <StatGrid
        items={[
          { label: "Templates", value: templates.length },
          { label: "Messages queued/sent", value: logs.length },
          { label: "Sent", value: logs.filter((l) => l.status === "sent").length },
          { label: "Queued", value: logs.filter((l) => l.status === "queued").length },
        ]}
      />
      <Panel title={`Templates (${templates.length})`}>
        {templates.length === 0 ? (
          <Empty title="No templates yet" hint="Create a WhatsApp/SMS template from the Messages page." />
        ) : (
          <Table head={["Name", "Channel", "Status", "Body"]}>
            {templates.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-2.5 font-medium text-os-text">{t.name}</td>
                <td className="px-4 py-2.5 uppercase text-os-secondary">{t.channel}</td>
                <td className="px-4 py-2.5"><Tag>{t.approvalStatus}</Tag></td>
                <td className="max-w-[360px] truncate px-4 py-2.5 text-[11px] text-os-muted">{t.body}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <Panel title="Recent sends">
        {logs.length === 0 ? (
          <Empty title="No message sent yet" hint="The delivery queue will appear here once you send a broadcast." />
        ) : (
          <Table head={["Member", "Channel", "Status", "Date"]}>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-2.5 text-os-text">{l.memberName ?? "—"}</td>
                <td className="px-4 py-2.5 uppercase text-os-secondary">{l.channel}</td>
                <td className="px-4 py-2.5"><Tag tone={l.status === "sent" ? "ok" : "warn"}>{l.status}</Tag></td>
                <td className="px-4 py-2.5 text-os-muted">{(l.sentAt ?? l.createdAt ?? "").slice(0, 10)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
