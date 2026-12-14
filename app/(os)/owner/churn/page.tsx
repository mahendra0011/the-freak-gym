import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listChurnRisk } from "@/lib/os/insights";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Churn Risk" };

export default async function ChurnPage() {
  const user = await requirePermission("reports.view");
  const rows = user.gymId && isDbConfigured() ? await listChurnRisk(user.gymId) : [];
  const high = rows.filter((r) => r.risk >= 60).length;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Churn Risk"
        desc="Rule-based risk score: absence + plan expiry + dues + status. High risk members ko WhatsApp se win-back bhejo."
      />
      <StatGrid
        items={[
          { label: "At-risk members", value: rows.length },
          { label: "High risk", value: high, hint: "score ≥ 60" },
          { label: "Dues at risk", value: formatINR(rows.reduce((a, r) => a + r.duesPending, 0)) },
          { label: "No visits logged", value: rows.filter((r) => r.daysSinceVisit == null).length },
        ]}
      />
      <Panel title={`Win-back queue (${rows.length})`}>
        {rows.length === 0 ? (
          <Empty title="Koi member at-risk nahi" hint="Sab active aur regular hain — achha sign hai." />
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
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">{formatINR(r.duesPending)}</td>
                <td className="px-4 py-2.5">
                  {r.phone ? (
                    <a
                      href={`https://wa.me/91${r.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(`Hi ${r.name}, ${"THE FREAK GYM"} se — aapko miss kar rahe hain! Aapka plan/dues check kar lein.`)}`}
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
