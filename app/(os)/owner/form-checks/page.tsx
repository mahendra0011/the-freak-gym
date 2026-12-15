import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listExercises } from "@/lib/os/coaching";
import { listFormCheckSubmissions } from "@/lib/os/form-checks";
import { formatDateTimeIST } from "@/lib/os/format";
import FormCheckReviewButton from "@/components/os/owner/FormCheckReviewButton";
import CopyCueButton from "@/components/os/owner/CopyCueButton";
import { Empty, ModuleHeader, Panel, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Form Checks" };

export default async function FormChecksPage() {
  const user = await requirePermission("training.assign");
  const [rows, submissions] =
    user.gymId && isDbConfigured()
      ? await Promise.all([
          listExercises(user.gymId),
          listFormCheckSubmissions(user.gymId, { limit: 30 }).catch(() => []),
        ])
      : [[], []];
  const withCues = rows.filter((r) => r.instructions || r.videoUrl);
  const pending = submissions.filter((s) => !s.reviewed);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <ModuleHeader
        title="Form Checks"
        desc="Exercise-wise coaching cues. Members send clips via Messages/Chat for video review; trainers can copy cues from here."
        action={
          <Link href="/owner/messages" className="os-btn os-btn-secondary os-btn-sm">
            Open Messages
          </Link>
        }
      />
      <Panel title={`Member submissions (${pending.length} awaiting review)`}>
        {submissions.length === 0 ? (
          <Empty
            title="No form-check submissions yet"
            hint="When a member runs AI form-check in the app, the result lands here for trainer review."
          />
        ) : (
          <div className="space-y-3">
            {submissions.map((s) => (
              <div key={s.id} className="rounded-xl border border-os-line bg-os-raised/40 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[13px] font-semibold text-os-text">
                    {s.memberName}{" "}
                    <span className="font-mono text-[10px] text-os-muted">{s.memberCode}</span>
                  </p>
                  <span className="text-[12px] text-os-secondary">· {s.exercise}</span>
                  {s.score != null && (
                    <Tag tone={s.score >= 8 ? "ok" : s.score >= 5 ? "warn" : "bad"}>{s.score}/10</Tag>
                  )}
                  {s.reviewed ? (
                    <Tag tone="ok">Reviewed</Tag>
                  ) : (
                    <FormCheckReviewButton submissionId={s.id} />
                  )}
                  <span className="ml-auto text-[10.5px] text-os-muted">
                    {formatDateTimeIST(s.createdAt)}
                  </span>
                </div>
                {s.fix.length > 0 && (
                  <p className="mt-1.5 text-[11.5px] text-os-secondary">
                    <span className="font-semibold text-os-text">Fix: </span>
                    {s.fix.join(" · ")}
                  </p>
                )}
                {s.safety && (
                  <p className="mt-1 text-[11.5px] text-os-warning">Safety: {s.safety}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title={`Form cue library (${withCues.length}/${rows.length})`}>
        {rows.length === 0 ? (
          <Empty title="Exercise library is empty" hint="Seed exercises first — cues will appear here." />
        ) : (
          <Table head={["Exercise", "Muscle", "Cue / instructions", "Video"]}>
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2.5 font-medium text-os-text">{e.name}</td>
                <td className="px-4 py-2.5 capitalize text-os-secondary">{e.musclePrimary}</td>
                <td className="max-w-[420px] px-4 py-2.5 text-[11.5px] text-os-secondary">
                  {e.instructions ?? (
                    <>
                      No cue yet —{" "}
                      <Link href="/owner/exercises" className="font-semibold text-os-accent hover:underline">
                        add it in the Exercise Library
                      </Link>
                      .
                    </>
                  )}
                  {(e.instructions || e.videoUrl) && (
                    <span className="ml-2 inline-block align-middle">
                      <CopyCueButton exerciseName={e.name} instructions={e.instructions} videoUrl={e.videoUrl} />
                    </span>
                  )}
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
