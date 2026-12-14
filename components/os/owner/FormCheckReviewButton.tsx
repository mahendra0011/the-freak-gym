"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { reviewFormCheckAction } from "@/app/actions/coaching";

export default function FormCheckReviewButton({ submissionId }: { submissionId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const mark = () => {
    setError(null);
    startTransition(async () => {
      const res = await reviewFormCheckAction(submissionId);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Could not mark reviewed");
    });
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={mark}
        disabled={pending}
        className="inline-flex items-center gap-1 rounded-lg bg-os-success px-2.5 py-1.5 text-[11px] font-semibold text-[#031018] transition hover:opacity-90 disabled:opacity-50"
      >
        {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
        Reviewed
      </button>
      {error && <span className="text-[10px] text-os-danger">{error}</span>}
    </span>
  );
}
