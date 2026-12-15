"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Undo2 } from "lucide-react";
import { setDocumentVerifiedAction } from "@/app/actions/documents";

export default function DocVerifyButton({
  documentId,
  verified,
}: {
  documentId: string;
  verified: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={busy || pending}
      onClick={() => {
        setBusy(true);
        startTransition(async () => {
          const res = await setDocumentVerifiedAction(documentId, !verified);
          setBusy(false);
          if (res.ok) router.refresh();
        });
      }}
      className={
        verified
          ? "inline-flex items-center gap-1 rounded-md border border-os-line px-2 py-1 text-[10px] font-semibold text-os-muted transition hover:bg-os-raised disabled:opacity-50"
          : "inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
      }
    >
      {verified ? <Undo2 className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
      {busy || pending ? "Saving…" : verified ? "Unverify" : "Verify"}
    </button>
  );
}
