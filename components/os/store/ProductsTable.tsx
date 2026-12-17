"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Power, Trash2 } from "lucide-react";
import type { ProductListRow } from "@/lib/os/store/products";
import { formatINR } from "@/lib/os/format";
import ProductActions from "./ProductActions";
import { Banner, Btn } from "./kit";

type BulkAction = "activate" | "deactivate" | "delete";

export default function ProductsTable({ items, canCost }: { items: ProductListRow[]; canCost: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const ids = useMemo(() => items.map((i) => i.id), [items]);
  const allChecked = ids.length > 0 && ids.every((id) => selected.has(id));
  const someChecked = selected.size > 0 && !allChecked;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allChecked ? new Set() : new Set(ids));
  }

  async function bulk(action: BulkAction) {
    const list = Array.from(selected);
    if (!list.length) return;
    const label = action === "activate" ? "activate" : action === "deactivate" ? "deactivate" : "delete";
    if (action === "delete" && !confirm(`${list.length} product(s) delete karna hai? Purane bills safe rahenge.`)) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const resp = await fetch("/api/v1/store/products/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: list, action }),
      });
      const data = (await resp.json()) as {
        updated?: number;
        failed?: number;
        results?: { id: string; ok: boolean; message?: string }[];
        message?: string;
      };
      if (!resp.ok) throw new Error(data.message || "Bulk action fail hua");
      const failed = data.failed ?? 0;
      if (failed > 0) {
        setError(`${failed} product(s) fail hue: ${data.results?.filter((x) => !x.ok).map((x) => x.message).filter(Boolean).slice(0, 3).join("; ")}`);
      } else {
        setNote(`Product(s) ${label} ho gaye`);
      }
      setSelected(new Set());
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bulk action fail hua");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Banner error={error} note={note} />
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-os-line bg-os-raised/60 px-4 py-2.5">
          <span className="text-[12px] font-semibold text-os-text">{selected.size} selected</span>
          <Btn variant="secondary" size="sm" disabled={busy} onClick={() => void bulk("activate")}>
            <Power className="h-3.5 w-3.5" /> Activate
          </Btn>
          <Btn variant="secondary" size="sm" disabled={busy} onClick={() => void bulk("deactivate")}>
            <Power className="h-3.5 w-3.5" /> Deactivate
          </Btn>
          <Btn variant="danger" size="sm" disabled={busy} onClick={() => void bulk("delete")}>
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Btn>
          <button type="button" className="os-btn os-btn-ghost os-btn-sm" onClick={() => setSelected(new Set())}>
            Clear
          </button>
        </div>
      )}
      {items.length === 0 ? (
        <p className="px-4 py-10 text-center text-[12px] text-os-muted">
          Koi product nahi mila — naya product add karo ya filter reset karo.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                <th className="w-9 px-4 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all products"
                    checked={allChecked}
                    ref={(el) => {
                      if (el) el.indeterminate = someChecked;
                    }}
                    onChange={toggleAll}
                    className="h-3.5 w-3.5 accent-[var(--os-accent)]"
                  />
                </th>
                {["Product", "Category / Brand", "MRP", "Selling", ...(canCost ? ["Cost"] : []), "GST", "Stock", "Status", ""].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-os-line/70">
              {items.map((p) => (
                <tr key={p.id} className={`hover:bg-os-raised/50 ${selected.has(p.id) ? "bg-os-raised/40" : ""}`}>
                  <td className="px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${p.name}`}
                      checked={selected.has(p.id)}
                      onChange={() => toggle(p.id)}
                      className="h-3.5 w-3.5 accent-[var(--os-accent)]"
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Link
                        href={`/owner/store/products/${p.id}/edit`}
                        className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-os-line bg-white"
                      >
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.imageUrl} alt={p.name} loading="lazy" className="h-full w-full object-contain p-0.5" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center bg-os-raised text-[11px] font-bold text-os-muted">
                            {p.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </Link>
                      <div className="min-w-0">
                        <Link href={`/owner/store/products/${p.id}/edit`} className="font-semibold text-os-text hover:text-os-accent">
                          {p.name}
                        </Link>
                        <p className="text-[10.5px] text-os-muted">
                          {p.sku ?? "No SKU"}
                          {p.barcode ? ` · ${p.barcode}` : ""}
                          {p.hasVariants ? ` · ${p.variantCount} variants` : ""}
                          {p.imageUrls && p.imageUrls.length > 1 ? ` · ${p.imageUrls.length} photos` : ""}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-os-secondary">
                    {p.categoryName ?? "—"}
                    <p className="text-[10.5px] text-os-muted">{p.brandName ?? "—"}</p>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(p.mrp)}</td>
                  <td className="px-4 py-2.5 font-medium tabular-nums text-os-text">{formatINR(p.sellingPrice || p.mrp)}</td>
                  {canCost && <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(p.avgCost || p.costPrice)}</td>}
                  <td className="px-4 py-2.5 tabular-nums text-os-secondary">{p.gstPercent}%</td>
                  <td className="px-4 py-2.5">
                    <span className={`font-semibold tabular-nums ${p.stock <= 0 ? "text-os-danger" : p.low ? "text-os-warning" : "text-os-text"}`}>
                      {p.stock} {p.unit}
                    </span>
                    <p className="text-[10.5px] text-os-muted">reorder @ {p.reorderLevel}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        p.status === "active"
                          ? "border-os-success/30 bg-os-success-soft text-os-success"
                          : "border-os-line bg-os-raised text-os-secondary"
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <ProductActions id={p.id} name={p.name} status={p.status} />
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
