"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Check, FileText, Loader2, RotateCcw } from "lucide-react";
import { setHealthReportStatusAction } from "@/app/actions/wellness";
import { cn } from "@/lib/utils";

type Row = {
  id: string;
  memberId: string;
  memberName: string;
  title: string;
  reportDate: string | null;
  summary: string | null;
  flagReason: string | null;
  status: string;
  createdAt: string;
  markers: { name: string; value: string; unit?: string; status: string }[];
};

export default function HealthReviewQueue({ reports }: { reports: Row[] }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);

  const setStatus = (id: string, status: "new" | "reviewed") => {
    setError(null);
    setPendingId(id);
    startTransition(async () => {
      const res = await setHealthReportStatusAction(id, status);
      if (!res.ok) setError(res.error ?? "Could not update report");
      setPendingId(null);
    });
  };

  const needsReview = reports.filter((r) => r.status !== "reviewed");
  const reviewed = reports.filter((r) => r.status === "reviewed");

  return (
    <section className="rounded-2xl border border-os-line bg-os-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <FileText className="h-4 w-4 text-os-accent" />
        <h2 className="text-[13px] font-semibold text-os-text">Member health reports - review queue</h2>
        <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-os-danger/40 bg-os-danger/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-os-danger">
          <AlertTriangle className="h-3 w-3" /> {needsReview.length} review needed
        </span>
      </div>
      <p className="mt-1 text-[11.5px] leading-relaxed text-os-muted">
        Reports uploaded by members where the AI found out-of-range markers. Review the flagged values, then adjust the member&apos;s diet
        plan or ask them to consult a doctor. The AI explanation is not a diagnosis.
      </p>

      {error && <p className="mt-2 text-[11px] text-os-danger">{error}</p>}

      {reports.length === 0 ? (
        <p className="mt-3 rounded-xl border border-os-line bg-os-raised px-3 py-4 text-center text-[11.5px] text-os-muted">
          No flagged health reports right now.
        </p>
      ) : (
        <div className="mt-3 space-y-2.5">
          {[...needsReview, ...reviewed].map((r) => {
            const open = openId === r.id;
            const done = r.status === "reviewed";
            return (
              <div
                key={r.id}
                className={cn(
                  "rounded-xl border p-3",
                  done ? "border-os-line bg-os-raised/40" : "border-os-danger/30 bg-os-danger/5"
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[12.5px] font-semibold text-os-text">{r.memberName}</p>
                  <span className="text-[11px] text-os-secondary">
                    {r.title}
                    {r.reportDate ? ` - ${r.reportDate}` : ""}
                  </span>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider",
                      done
                        ? "border-os-success/40 bg-os-success/10 text-os-success"
                        : "border-os-danger/40 bg-os-danger/10 text-os-danger"
                    )}
                  >
                    {done ? "Reviewed" : "Review needed"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : r.id)}
                    className="ml-auto text-[11px] font-semibold text-os-accent hover:underline"
                  >
                    {open ? "Hide details" : "View details"}
                  </button>
                </div>

                {r.flagReason && <p className="mt-1.5 text-[11.5px] leading-relaxed text-os-danger">{r.flagReason}</p>}

                {open && (
                  <div className="mt-2 space-y-2">
                    {r.markers.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-os-line bg-os-surface">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-os-raised text-[9.5px] uppercase tracking-wider text-os-muted">
                            <tr>
                              <th className="px-2.5 py-1.5 font-semibold">Marker</th>
                              <th className="px-2.5 py-1.5 font-semibold">Value</th>
                              <th className="px-2.5 py-1.5 font-semibold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-os-line/70">
                            {r.markers
                              .filter((m) => m.status === "high" || m.status === "low")
                              .concat(r.markers.filter((m) => m.status !== "high" && m.status !== "low"))
                              .slice(0, 20)
                              .map((m, i) => (
                                <tr key={`${m.name}-${i}`}>
                                  <td className="px-2.5 py-1.5 text-os-text">{m.name}</td>
                                  <td className="px-2.5 py-1.5 tabular-nums text-os-secondary">
                                    {m.value} {m.unit ?? ""}
                                  </td>
                                  <td
                                    className={cn(
                                      "px-2.5 py-1.5 font-semibold uppercase",
                                      m.status === "high"
                                        ? "text-os-danger"
                                        : m.status === "low"
                                          ? "text-os-warning"
                                          : "text-os-muted"
                                    )}
                                  >
                                    {m.status}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {r.summary && (
                      <p className="whitespace-pre-wrap rounded-lg border border-os-line bg-os-surface px-3 py-2 text-[11px] leading-relaxed text-os-secondary">
                        {r.summary}
                      </p>
                    )}
                  </div>
                )}

                <div className="mt-2 flex items-center gap-2">
                  {done ? (
                    <button
                      type="button"
                      onClick={() => setStatus(r.id, "new")}
                      disabled={pending && pendingId === r.id}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-os-line px-2.5 text-[10.5px] font-semibold text-os-secondary hover:border-os-accent/40 disabled:opacity-50"
                    >
                      {pending && pendingId === r.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />}
                      Reopen
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setStatus(r.id, "reviewed")}
                      disabled={pending && pendingId === r.id}
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-os-accent px-2.5 text-[10.5px] font-semibold text-[#031018] hover:bg-os-accent-strong disabled:opacity-50"
                    >
                      {pending && pendingId === r.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                      Mark reviewed
                    </button>
                  )}
                  <span className="text-[10px] text-os-muted">Uploaded {r.createdAt.slice(0, 10)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
