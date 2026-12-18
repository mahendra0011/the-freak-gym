"use client";

import { useRef, useState, useTransition } from "react";
import { AlertTriangle, FileText, Info, Loader2, Trash2, Upload } from "lucide-react";
import { deleteHealthReportAction } from "@/app/actions/wellness";
import { fileToCompressedDataUrl, isSupportedReportFile } from "@/lib/os/clientImage";
import { cn } from "@/lib/utils";

type Marker = {
  name: string;
  value: string;
  unit?: string;
  range?: string;
  status: "low" | "normal" | "high" | "unknown";
  meaning?: string;
};

type ReportRow = {
  id: string;
  title: string;
  reportDate: string | null;
  markers: Marker[];
  summary: string | null;
  flagged: boolean;
  flagReason: string | null;
  status: string;
  createdAt: string;
};

type Analysis = {
  title: string;
  reportDate: string | null;
  markers: Marker[];
  summary: string;
  flagged: boolean;
  flagReason: string | null;
  dietNotes: string[];
  disclaimer: string;
};

const STATUS_CLS: Record<string, string> = {
  low: "border-os-warning/40 bg-os-warning/10 text-os-warning",
  high: "border-os-danger/40 bg-os-danger/10 text-os-danger",
  normal: "border-os-success/40 bg-os-success/10 text-os-success",
  unknown: "border-os-line bg-os-raised text-os-muted",
};

export default function HealthReportPanel({ history }: { history: ReportRow[] }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [reportDate, setReportDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const pickFile = async (file: File | undefined) => {
    setError(null);
    setAnalysis(null);
    setSavedNote(null);
    if (!file) return;
    if (!isSupportedReportFile(file)) {
      setError("Use a PNG, JPEG, WebP photo or a PDF of your report");
      return;
    }
    if (file.size > 3_800_000) {
      setError("File is too large (max about 3.5 MB). Take a photo of the report page instead.");
      return;
    }
    try {
      if (file.type === "application/pdf") {
        const raw = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ""));
          reader.onerror = () => reject(new Error("read failed"));
          reader.readAsDataURL(file);
        });
        setImage(raw);
      } else {
        setImage(await fileToCompressedDataUrl(file, { maxDim: 1700, quality: 0.86 }));
      }
      setFileName(file.name);
    } catch {
      setError("Could not read that file. Try another one.");
    }
  };

  const analyze = async () => {
    if (!image && text.trim().length < 20) {
      setError("Upload a report file or paste the report text first");
      return;
    }
    setBusy(true);
    setError(null);
    setAnalysis(null);
    setSavedNote(null);
    try {
      const res = await fetch("/api/v1/ai/health-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: image ?? undefined,
          text: text.trim() || undefined,
          title: title.trim() || undefined,
          reportDate: reportDate || undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { result?: Analysis; saved?: { id: string; flagged: boolean } | null; error?: string }
        | null;
      if (!res.ok || !data?.result) {
        setError(data?.error || "Could not read the report. Please try again.");
      } else {
        setAnalysis(data.result);
        if (data.saved) setSavedNote(data.saved.flagged ? "Saved. Your coach/dietitian has been alerted to review." : "Saved to your report history.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const removeReport = (id: string) => {
    startTransition(async () => {
      const res = await deleteHealthReportAction(id);
      if (!res.ok) setError(res.error ?? "Could not remove report");
    });
  };

  const inputCls =
    "h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50";

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-os-accent" />
          <h2 className="text-[13px] font-semibold text-os-text">Health report reader</h2>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-os-muted">
          Upload a blood test or lab report. AI explains each value in plain language for awareness and flags anything your dietitian or
          doctor should review. It does not diagnose or prescribe.
        </p>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Report title (optional)</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Complete blood count" className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Report date (optional)</span>
            <input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} className={inputCls} />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => void pickFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-os-line bg-os-raised px-3 text-[12px] font-semibold text-os-secondary hover:border-os-accent/40"
          >
            <Upload className="h-3.5 w-3.5" /> {fileName ? "Change file" : "Upload photo or PDF"}
          </button>
          {fileName && (
            <span className="max-w-[180px] truncate text-[11px] text-os-muted">{fileName}</span>
          )}
          {image && (
            <button
              type="button"
              onClick={() => {
                setImage(null);
                setFileName("");
              }}
              className="text-[11px] font-semibold text-os-danger hover:underline"
            >
              Remove
            </button>
          )}
        </div>

        <label className="mt-3 block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Or paste report text</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            maxLength={12000}
            placeholder="Hemoglobin 11.2 g/dL (13.0-17.0) Low&#10;Vitamin D 18 ng/mL (30-100) Low&#10;Fasting sugar 98 mg/dL (70-100) Normal"
            className="w-full rounded-xl border border-os-line bg-os-inset px-3 py-2 text-[12px] text-os-text outline-none focus:border-os-accent/50"
          />
        </label>

        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => void analyze()}
            disabled={busy}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            {busy ? "Reading report..." : "Explain my report"}
          </button>
          {error && <span className="text-[11px] text-os-danger">{error}</span>}
          {savedNote && <span className="text-[11px] text-os-success">{savedNote}</span>}
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-os-muted">
          Uploads are private to your account. AI can make mistakes reading poor-quality photos - always check values against your original
          report.
        </p>
      </section>

      {analysis && (
        <section className="rounded-2xl border border-os-line bg-os-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13px] font-semibold text-os-text">{analysis.title}</h2>
            {analysis.reportDate && <span className="text-[10.5px] text-os-muted">{analysis.reportDate}</span>}
            {analysis.flagged && (
              <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-os-danger/40 bg-os-danger/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-os-danger">
                <AlertTriangle className="h-3 w-3" /> Dietitian review needed
              </span>
            )}
          </div>

          {analysis.flagged && analysis.flagReason && (
            <div className="mt-2 rounded-xl border border-os-danger/30 bg-os-danger/5 p-3 text-[11.5px] leading-relaxed text-os-secondary">
              <span className="font-semibold text-os-danger">Flagged: </span>
              {analysis.flagReason}
              <p className="mt-1 text-[10.5px] text-os-muted">Your gym coach/dietitian has been notified to review your plan. This is not an emergency service.</p>
            </div>
          )}

          {analysis.summary && <p className="mt-3 whitespace-pre-wrap text-[12px] leading-relaxed text-os-secondary">{analysis.summary}</p>}

          <div className="mt-3 overflow-x-auto rounded-xl border border-os-line">
            <table className="w-full text-left text-[11.5px]">
              <thead className="bg-os-raised text-[10px] uppercase tracking-wider text-os-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Marker</th>
                  <th className="px-3 py-2 font-semibold">Value</th>
                  <th className="px-3 py-2 font-semibold">Reference</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">What it means</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-os-line/70">
                {analysis.markers.map((m, i) => (
                  <tr key={`${m.name}-${i}`}>
                    <td className="px-3 py-2 font-medium text-os-text">{m.name}</td>
                    <td className="px-3 py-2 tabular-nums text-os-text">
                      {m.value} {m.unit ?? ""}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-os-muted">{m.range ?? "-"}</td>
                    <td className="px-3 py-2">
                      <span className={cn("rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider", STATUS_CLS[m.status])}>
                        {m.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-os-muted">{m.meaning ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {analysis.dietNotes.length > 0 && (
            <div className="mt-3 rounded-xl border border-os-line bg-os-raised p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Diet notes for discussion with your dietitian</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-os-secondary">
                {analysis.dietNotes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-3 flex items-start gap-2 rounded-xl border border-os-warning/30 bg-os-warning/10 p-3">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-os-warning" />
            <p className="text-[11px] leading-relaxed text-os-secondary">{analysis.disclaimer}</p>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Report history</h2>
        {history.length === 0 ? (
          <p className="mt-2 text-[11.5px] text-os-muted">No reports saved yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-os-line/70">
            {history.map((r) => (
              <li key={r.id} className="py-2.5">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-semibold text-os-text">
                      {r.title}
                      {r.reportDate ? <span className="font-normal text-os-muted"> - {r.reportDate}</span> : null}
                    </p>
                    <p className="text-[10.5px] text-os-muted">
                      {r.markers.length} values - {r.flagged ? "flagged for dietitian review" : "no values flagged"}
                    </p>
                  </div>
                  {r.flagged && (
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-os-danger/40 bg-os-danger/10 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-os-danger">
                      <AlertTriangle className="h-3 w-3" /> Review needed
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removeReport(r.id)}
                    disabled={pending}
                    className="shrink-0 rounded-lg border border-os-line p-1.5 text-os-muted hover:border-os-danger/40 hover:text-os-danger disabled:opacity-50"
                    aria-label="Delete report"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {r.flagReason && <p className="mt-1 text-[11px] text-os-danger">{r.flagReason}</p>}
                <details className="mt-1.5 rounded-lg border border-os-line bg-os-raised px-2.5 py-1.5">
                  <summary className="cursor-pointer text-[11px] font-semibold text-os-accent">View details</summary>
                  <ul className="mt-1.5 space-y-1">
                    {r.markers.map((m, i) => (
                      <li key={`${m.name}-${i}`} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-os-secondary">{m.name}</span>
                        <span className="tabular-nums text-os-muted">
                          {m.value} {m.unit ?? ""} - {m.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {r.summary && <p className="mt-2 whitespace-pre-wrap text-[11px] leading-relaxed text-os-muted">{r.summary}</p>}
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
