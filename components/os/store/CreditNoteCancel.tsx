"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { XCircle } from "lucide-react";
import { Btn } from "./kit";

/** Unused credit note ko cancel karta is (API: /credit-notes/[id]/cancel). */
export default function CreditNoteCancel({
  id,
  creditNoteNo,
  usedAmount,
  cancelled,
}: {
  id: string;
  creditNoteNo: string;
  usedAmount: number;
  cancelled: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    if (!confirm(`Credit note ${creditNoteNo} cancel do is?`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/store/credit-notes/${id}/cancel`, { method: "POST" });
      const payload = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(payload.message || "could not be cancelled");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "could not be cancelled");
    } finally {
      setBusy(false);
    }
  }

  if (cancelled) return <span className="text-[10.5px] text-os-muted">Cancelled</span>;
  if (usedAmount > 0.005) return <span className="text-[10.5px] text-os-muted">Used — cancel not will be</span>;

  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <Btn variant="ghost" disabled={busy} title="Cancel unused credit note" onClick={() => void cancel()}>
        <XCircle className="h-3.5 w-3.5 text-os-danger" /> {busy ? "…" : "Cancel"}
      </Btn>
      {error && <span className="text-[10px] text-os-danger">{error}</span>}
    </span>
  );
}
