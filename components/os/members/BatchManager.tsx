"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Layers, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createBatchAction, importMembersAction } from "@/app/actions/members";
import type { BatchOption } from "@/lib/os/batch-types";

export default function BatchManager({
  batches,
  trainers = [],
}: {
  batches: BatchOption[];
  trainers?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [timing, setTiming] = useState("");
  const [trainerId, setTrainerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const addBatch = () => {
    setError(null);
    startTransition(async () => {
      const res = await createBatchAction({ name, timing: timing || undefined, trainerId: trainerId || null });
      if (res.ok) {
        setName("");
        setTiming("");
        setTrainerId("");
        router.refresh();
      } else setError(res.error ?? "Batch could not be created");
    });
  };

  const onFile = async (file: File) => {
    setError(null);
    setNotice(null);
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setError("CSV needs a header + at least 1 row");
      return;
    }
    const header = lines[0].toLowerCase().split(",").map((h) => h.trim());
    const idx = (key: string) => header.indexOf(key);
    const rows = lines.slice(1).map((line) => {
      const cells = line.split(",").map((c) => c.trim());
      return {
        name: cells[idx("name")] ?? "",
        phone: (cells[idx("phone")] ?? "").replace(/\D/g, "").slice(-10),
        email: cells[idx("email")] ?? "",
        gender: (cells[idx("gender")] ?? "") as "" | "male" | "female" | "other",
        dob: cells[idx("dob")] ?? "",
      };
    });

    startTransition(async () => {
      const res = await importMembersAction({ rows });
      if (res.ok) {
        setNotice(`Import done: ${res.imported} added, ${res.skipped} skipped`);
        router.refresh();
      } else setError(res.error ?? "Import failed");
    });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
        <h2 className="flex items-center gap-2 font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
          <Layers className="h-4 w-4 text-[#0a8cff]" /> Batches ({batches.length})
        </h2>
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Morning batch" />
          <Input value={timing} onChange={(e) => setTiming(e.target.value)} placeholder="6–8 AM" />
          <select
            value={trainerId}
            onChange={(e) => setTrainerId(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none"
            aria-label="Trainer"
          >
            <option value="">No trainer</option>
            {trainers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <Button onClick={addBatch} disabled={pending || !name.trim()}>Add batch</Button>
        </div>
        <ul className="mt-4 space-y-1.5">
          {batches.length === 0 ? (
            <li className="text-[12px] text-white/30">No batches yet. Create a morning/evening batch.</li>
          ) : (
            batches.map((b) => (
              <li key={b.id} className="flex items-center justify-between rounded-lg border border-white/[0.06] px-3 py-2 text-[12px]">
                <span className="font-medium text-white">{b.name}</span>
                <span className="text-white/40 tabular-nums">{b.timing ?? "—"}</span>
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
        <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
          Import / Export
        </h2>
        <p className="mt-2 text-[11px] leading-relaxed text-white/35">
          CSV columns: <span className="font-mono text-white/55">name,phone,email,gender,dob</span>.
          Duplicate phone rows will be skipped. The export includes all members.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href="/api/v1/members/export"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 px-4 text-[12px] font-semibold text-white/70 transition hover:text-white"
          >
            <Download className="h-4 w-4" /> Export members (CSV)
          </a>
          <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={pending}>
            <Upload className="h-4 w-4" /> Import CSV
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFile(f);
              e.target.value = "";
            }}
          />
        </div>

        <div className="sr-only"><Label htmlFor="batch-name">Batch name</Label></div>
        {error && <p className="mt-3 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]">{error}</p>}
        {notice && <p className="mt-3 rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3 py-2 text-[11px] text-[#7dffb8]">{notice}</p>}
      </div>
    </div>
  );
}
