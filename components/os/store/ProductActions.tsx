"use client";

import { useRouter } from "next/navigation";
import { Copy, Pencil, Power, Trash2 } from "lucide-react";
import { deleteProductAction, duplicateProductAction, updateProductAction } from "@/app/actions/store";
import { Btn, useRunner } from "./kit";

export default function ProductActions({
  id,
  name,
  status,
}: {
  id: string;
  name: string;
  status: "active" | "inactive";
}) {
  const router = useRouter();
  const r = useRunner();
  return (
    <div className="flex items-center justify-end gap-1">
      <Btn variant="ghost" title="Edit" onClick={() => router.push(`/owner/store/products/${id}/edit`)}>
        <Pencil className="h-3.5 w-3.5" />
      </Btn>
      <Btn
        variant="ghost"
        title={status === "active" ? "Deactivate" : "Activate"}
        disabled={r.busy}
        onClick={() =>
          void r.run(() => updateProductAction(id, { status: status === "active" ? "inactive" : "active" }), {
            success: status === "active" ? "Product deactivated" : "Product activated",
          })
        }
      >
        <Power className="h-3.5 w-3.5" />
      </Btn>
      <Btn
        variant="ghost"
        title="Duplicate"
        disabled={r.busy}
        onClick={() =>
          void r.run(() => duplicateProductAction(id), {
            success: "Copy created (inactive) - review and activate it",
            onOk: (d) => router.push(`/owner/store/products/${d?.id ?? ""}/edit`),
            refresh: false,
          })
        }
      >
        <Copy className="h-3.5 w-3.5" />
      </Btn>
      <Btn
        variant="ghost"
        title="Delete"
        disabled={r.busy}
        onClick={() => {
          if (confirm(`Move "${name}" to Trash? It will be removed from POS and the member app. Old bills stay safe, and you can restore it from Trash.`)) {
            void r.run(() => deleteProductAction(id), { success: "Product moved to Trash" });
          }
        }}
      >
        <Trash2 className="h-3.5 w-3.5 text-os-danger" />
      </Btn>
      {r.error && <span className="text-[10.5px] text-os-danger">{r.error}</span>}
    </div>
  );
}
