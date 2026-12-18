"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { restoreProductAction } from "@/app/actions/store";
import type { ProductListRow } from "@/lib/os/store/products";
import { formatDateTimeIST } from "@/lib/os/format";
import { Banner, Btn, useRunner } from "./kit";

/** Trash list for soft-deleted products with a Restore action. */
export default function ProductsTrashTable({ items }: { items: ProductListRow[] }) {
  const r = useRunner();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function restore(p: ProductListRow) {
    setBusyId(p.id);
    await r.run(() => restoreProductAction(p.id), {
      success: `"${p.name}" restored (inactive) - edit it and set it active when ready`,
    });
    setBusyId(null);
  }

  return (
    <div>
      <Banner error={r.error} note={r.note} />
      {items.length === 0 ? (
        <p className="px-4 py-10 text-center text-[12px] text-os-muted">Trash is empty. Deleted products appear here and can be restored.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                {["Product", "Category / Brand", "Stock", "Deleted", ""].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-os-line/70">
              {items.map((p) => (
                <tr key={p.id} className="hover:bg-os-raised/50">
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-os-text">{p.name}</p>
                    <p className="text-[10.5px] text-os-muted">{p.sku ?? "No SKU"}</p>
                  </td>
                  <td className="px-4 py-2.5 text-os-secondary">
                    {p.categoryName ?? "—"}
                    <p className="text-[10.5px] text-os-muted">{p.brandName ?? "—"}</p>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-os-secondary">
                    {p.stock} {p.unit}
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-os-muted tabular-nums">
                    {p.deletedAt ? formatDateTimeIST(p.deletedAt) : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Btn variant="secondary" size="sm" disabled={busyId === p.id} onClick={() => void restore(p)}>
                      <RotateCcw className="h-3.5 w-3.5" /> {busyId === p.id ? "Restoring…" : "Restore"}
                    </Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
