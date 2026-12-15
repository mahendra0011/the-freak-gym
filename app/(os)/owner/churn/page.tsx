import type { Metadata } from "next";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { isDbConfigured } from "@/lib/db/client";
import { listChurnRisk } from "@/lib/os/insights";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Churn Risk" };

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
        reasons: r.reasons.map((s) => s.replace(/₹[\d,.\s]*/g, "dues").replace(/\bINR\b/g, "")),
      }));
  const high = rows.filter((r) => r.risk >= 60).length;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Churn Risk"
        desc="Rule-based risk score: absence + plan expiry + dues + status. Send a WhatsApp win-back to high-risk members."
      />
      <StatGrid
        items={[
          { label: "At-risk members", value: rows.length },
          { label: "High risk", value: high, hint: "score ≥ 60" },
          { label: "Dues at risk", value: canRevenue ? formatINR(rows.reduce((a, r) => a + r.duesPending, 0)) : "Hidden" },
          { label: "No visits logged", value: rows.filter((r) => r.daysSinceVisit == null).length },
        ]}
      />
      <Panel title={`Win-back queue (${rows.length})`}>
        {rows.length === 0 ? (
          <Empty title="No at-risk members" hint="Everyone is active and regular — that's a good sign." />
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
                <td className="max-w-[280px] px-4 py-2.5 text-[11px] text-os-secondary">{r.reasons.join(" · ") || "—"}</td>
                <td className="px-4 py-2.5 text-os-secondary">
                  {r.daysSinceVisit == null ? "never" : `${r.daysSinceVisit}d ago`}
                </td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{canRevenue ? formatINR(r.duesPending) : "Hidden"}</td>
                <td className="px-4 py-2.5">
                  {r.phone ? (
                    <a
                      href={`https://wa.me/91${r.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(`Hi ${r.name}, ${"THE FREAK GYM"} — we miss you! Please check your plan/dues.`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11.5px] font-semibold text-os-accent hover:underline"
                    >
                      WhatsApp →
                    </a>
                  ) : (
                    <span className="text-os-muted">no phone</span>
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
