"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import {
  deleteBodyMetricAction,
  deleteFoodLogAction,
  deleteWorkoutSetAction,
} from "@/app/actions/coaching";
import { deleteCardioAction } from "@/app/actions/cardio";

function DeleteButton({
  label,
  run,
}: {
  label: string;
  run: () => Promise<{ ok: boolean; error?: string }>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={busy || pending}
      onClick={() => {
        setBusy(true);
        startTransition(async () => {
          const res = await run();
          setBusy(false);
          if (res.ok) router.refresh();
        });
      }}
      className="inline-flex shrink-0 items-center justify-center rounded-md border border-os-line p-1.5 text-os-muted transition hover:border-[#ff4d4d]/40 hover:text-[#ff8a8a] disabled:opacity-50"
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}

export function DeleteSetButton({ setId }: { setId: string }) {
  return <DeleteButton label="Delete this set" run={() => deleteWorkoutSetAction(setId)} />;
}

export function DeleteMetricButton({ date }: { date: string }) {
  return <DeleteButton label="Delete this entry" run={() => deleteBodyMetricAction(date)} />;
}

export function DeleteFoodButton({ logId }: { logId: string }) {
  return <DeleteButton label="Remove this meal" run={() => deleteFoodLogAction(logId)} />;
}

export function DeleteCardioButton({ sessionId }: { sessionId: string }) {
  return <DeleteButton label="Delete this cardio session" run={() => deleteCardioAction(sessionId)} />;
}
