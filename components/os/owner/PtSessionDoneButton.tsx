"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { completePtSessionAction } from "@/app/actions/classes";

export default function PtSessionDoneButton({ packId }: { packId: string }) {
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
          const res = await completePtSessionAction(packId);
          setBusy(false);
          if (res.ok) router.refresh();
        });
      }}
      className="inline-flex items-center gap-1 rounded-md border border-[#0a8cff]/30 bg-[#0a8cff]/10 px-2 py-1 text-[10px] font-semibold text-[#7cc4ff] transition hover:bg-[#0a8cff]/20 disabled:opacity-50"
    >
      <CheckCircle2 className="h-3 w-3" /> {busy || pending ? "Saving…" : "Session done"}
    </button>
  );
}
