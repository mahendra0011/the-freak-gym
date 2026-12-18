"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteProductAction } from "@/app/actions/store";
import { Btn, useRunner } from "./kit";

/** Delete (move to Trash) button — used on cards, the list, the edit page and the form footer. */
export default function ProductDeleteButton({
  id,
  name,
  label = false,
  redirectTo,
  variant = "ghost",
  className,
}: {
  id: string;
  name: string;
  label?: boolean;
  redirectTo?: string;
  variant?: "ghost" | "danger" | "secondary";
  className?: string;
}) {
  const router = useRouter();
  const r = useRunner();

  async function handleDelete() {
    const ok = confirm(
      `Move "${name}" to Trash?\n\nIt will be removed from POS and the member app. Old bills stay safe, and you can restore it anytime from Trash.`
    );
    if (!ok) return;
    await r.run(() => deleteProductAction(id), {
      success: "Product moved to Trash",
      refresh: false,
      onOk: () => {
        if (redirectTo) router.push(redirectTo);
        else router.refresh();
      },
    });
  }

  return (
    <>
      <Btn
        variant={variant}
        size="sm"
        disabled={r.busy}
        title={label ? undefined : "Move to Trash"}
        className={className}
        onClick={() => void handleDelete()}
      >
        <Trash2 className="h-3.5 w-3.5 text-os-danger" />
        {label ? (r.busy ? "Moving…" : "Delete product") : null}
      </Btn>
      {r.error && <span className="text-[10.5px] font-medium text-os-danger">{r.error}</span>}
    </>
  );
}
