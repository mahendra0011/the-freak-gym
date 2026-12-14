"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addDocumentAction } from "@/app/actions/members";

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

export default function MemberDocForm({ memberId }: { memberId: string }) {
  const router = useRouter();
  const [type, setType] = useState("id");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const res = await addDocumentAction({ memberId, type, url });
      if (res.ok) {
        setUrl("");
        router.refresh();
      } else setError(res.error ?? "Document could not be added");
    });
  };

  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
      <h3 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
        Add document link
      </h3>
      <p className="mt-1 text-[11px] text-white/35">
        Upload the file to Drive/S3 and paste the link here (storage provider coming later).
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto]">
        <select value={type} onChange={(e) => setType(e.target.value)} className={SELECT_CLASS} aria-label="Document type">
          <option value="id">ID proof</option>
          <option value="medical">Medical certificate</option>
          <option value="agreement">Agreement</option>
          <option value="parq">PAR-Q</option>
        </select>
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://drive.google.com/…" />
        <Button onClick={submit} disabled={pending || !url.trim()}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>
      {error && <p className="mt-2 text-[11px] text-[#ff8a8a]">{error}</p>}
      <div className="sr-only">
        <Label htmlFor="doc-url">Document URL</Label>
      </div>
    </div>
  );
}
