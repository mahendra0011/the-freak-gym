"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { requestDietPlanAction } from "@/app/actions/coaching";
import { Button } from "@/components/ui/button";

/** Ask the trainer to generate a fresh 7-day draft plan for approval. */
export default function RequestPlanButton() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ask = () => {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const res = await requestDietPlanAction();
      if (res.ok) {
        setMessage("A new 7-day draft plan was sent to your trainer for approval.");
        router.refresh();
      } else setError(res.error ?? "Diet plan could not be generated");
    });
  };

  return (
    <div className="mt-3 flex flex-col items-center gap-1.5">
      <Button type="button" size="sm" onClick={ask} disabled={pending}>
        <Sparkles className="h-3.5 w-3.5" /> {pending ? "Generating…" : "Request a 7-day plan"}
      </Button>
      {message && <p className="text-[11px] text-os-success">{message}</p>}
      {error && <p className="text-[11px] text-os-danger">{error}</p>}
    </div>
  );
}
