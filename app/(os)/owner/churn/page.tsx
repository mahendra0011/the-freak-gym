import type { Metadata } from "next";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { isDbConfigured } from "@/lib/db/client";
import { listChurnRisk } from "@/lib/os/insights";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Churn Risk" };

/** Personalized win-back script: mentions why the member is flagged and offers one free PT session. */
function rescueMessage(name: string, risk: number, reasons: string[], daysSinceVisit: number | null, gymName = "The Freak Gym"): string {
  const first = name.split(" ")[0] || name;
  const missing: string[] = [];
  if (daysSinceVisit != null && daysSinceVisit >= 7) missing.push(`${daysSinceVisit} days since your last visit`);
  else if (daysSinceVisit == null) missing.push("we have not seen you at the gym yet");
  const reasonText = reasons
    .map((r) => r.replace(/INR\s*[\d,.]+/gi, "").replace(/^[\s,]+|[\s,]+$/g, "").trim())
    .filter((r) => r && !/^[\d.\s]+$/.test(r))
    .slice(0, 2);
  const why = missing.concat(reasonText).join(", ");
  const body = why ? `We noticed ${why}. ` : "";
  return (
    `Hi ${first}, this is ${gymName}. ${body}` +
    `We would love to help you get back on track - reply YES and we will book you one FREE personal training session with a coach this week ` +
    `plus a quick plan review. Your progress matters to us.`
  );
}

export default async function ChurnPage() {
  const user = await requirePermission("reports.view");
  const perms = await currentPermissions(user);
  const canRevenue = hasPermission({ role: user.role, perms }, "reports.revenue");
  const rawRows = user.gymId && isDbConfigured() ? await listChurnRisk(user.gymId) : [];
  const rows = canRevenue
    ? rawRows
    : rawRows.map((r) => ({
        ...r,
        duesPending: 0,
        reasons: r.reasons.map((s) => s.replace(/[^\x00-\x7F]*[\d,.\s]*[\d,.]+/g, "dues").replace(/\bINR\b/g, "")),
      }));
  const high = rows.filter((r) => r.risk >= 60).length;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Churn Risk"
        desc="Rule-based risk score: absence + plan expiry + dues + status. Send a WhatsApp win-back with a free personal training session to high-risk members."
      />
      <StatGrid
        items={[
          { label: "At-risk members", value: rows.length },
          { label: "High risk", value: high, hint: "score >= 60" },
          { label: "Dues at risk", value: canRevenue ? formatINR(rows.reduce((a, r) => a + r.duesPending, 0)) : "Hidden" },
          { label: "No visits logged", value: rows.filter((r) => r.daysSinceVisit == null).length },
        ]}
      />
      <Panel title={`Win-back queue (${rows.length})`}>
        {rows.length === 0 ? (
          <Empty title="No at-risk members" hint="Everyone is active and regular - that's a good sign." />
        ) : (
          <Table head={["Member", "Risk", "Reasons", "Last visit", "Dues", "Action"]}>
            {rows.map((r) => (
              <tr key={r.memberId}>
                <td className="px-4 py-2.5 font-medium text-os-text">
                  {r.name}
                  {r.phone && <span className="ml-2 text-[10px] text-os-muted">{r.phone}</span>}
                </td>
                <td className="px-4 py-2.5">
                  <Tag tone={r.risk >= 60 ? "bad" : r.risk >= 40 ? "warn" : "neutral"}>{r.risk}</Tag>
                </td>
                <td className="max-w-[280px] px-4 py-2.5 text-[11px] text-os-secondary">{r.reasons.join(" | ") || "-"}</td>
                <td className="px-4 py-2.5 text-os-secondary">
                  {r.daysSinceVisit == null ? "never" : `${r.daysSinceVisit}d ago`}
                </td>
                <td className="px-4 py-2.5 tabular-nums text-os-secondary">{canRevenue ? formatINR(r.duesPending) : "Hidden"}</td>
                <td className="px-4 py-2.5">
                  {r.phone ? (
                    <a
                      href={`https://wa.me/91${r.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(
                        rescueMessage(r.name, r.risk, r.reasons, r.daysSinceVisit)
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11.5px] font-semibold text-os-accent hover:underline"
                    >
                      WhatsApp rescue
                    </a>
                  ) : (
                    <span className="text-os-muted">no phone</span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
        <p className="border-t border-os-line px-4 py-2.5 text-[10.5px] leading-relaxed text-os-muted">
          The WhatsApp message opens in WhatsApp Web or the app with a ready script: why the member was flagged plus an offer for one
          free personal training session this week. Nothing is sent automatically - review and press send there.
        </p>
      </Panel>
    </div>
  );
}
