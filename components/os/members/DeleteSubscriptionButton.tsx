"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteSubscriptionAction } from "@/app/actions/members";

export default function DeleteSubscriptionButton({
  subscriptionId,
  memberId,
}: {
  subscriptionId: string;
  memberId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleDelete() {
    if (busy) return;
    if (!window.confirm("Delete this membership? This cannot be undone.")) return;
    setBusy(true);
    const res = await deleteSubscriptionAction(subscriptionId, memberId);
    setBusy(false);
    if (!res.ok) {
      window.alert(res.error ?? "Could not delete membership.");
      return;
    }
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={busy}
      title="Delete membership"
      className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[10px] font-semibold text-red-400 transition hover:bg-red-500/20 disabled:opacity-50"
    >
      <Trash2 className="h-3 w-3" />
      <span>{busy ? "Deleting..." : "Delete"}</span>
    </button>
  );
}
