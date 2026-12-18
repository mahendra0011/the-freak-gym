"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, Upload, X } from "lucide-react";
import { Banner, Btn, useRunner } from "./kit";

type ImportResult = {
  dryRun: boolean;
  total: number;
  valid?: number;
  created?: number;
  updated?: number;
  errors?: { row: number; field: string; message: string }[];
  preview?: { row: number; name: string; sku: string | null }[];
  message?: string;
};

/**
 * Export CSV/XLSX links (respect current filters) + CSV/XLSX import with dry-run preview.
 * Import columns: name*, sku, barcode, category, brand, unit, mrp*, selling_price,
 * cost_price, gst_percent, hsn_code, opening_stock, reorder_level, status.
 */
export default function ProductsImportExport({ query }: { query: { q?: string; categoryId?: string; status?: string } }) {
  const router = useRouter();
  const r = useRunner();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);

  function exportUrl(format: "csv" | "xlsx") {
    const u = new URLSearchParams();
    u.set("format", format);
    if (query.q) u.set("q", query.q);
    if (query.categoryId) u.set("categoryId", query.categoryId);
    if (query.status && query.status !== "active") u.set("status", query.status);
    return `/api/v1/store/products/export?${u.toString()}`;
  }

  async function runImport(dryRun: boolean) {
    if (!file) return r.setError("Choose a CSV/XLSX file first");
    setBusy(true);
    r.setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const resp = await fetch(`/api/v1/store/products/import${dryRun ? "?dryRun=1" : ""}`, { method: "POST", body: fd });
      const data = (await resp.json()) as ImportResult;
      if (!resp.ok) throw new Error((data as { message?: string }).message || "Import failed");
      if (dryRun) {
        setPreview(data);
        setResult(null);
      } else {
        setResult(data);
        setPreview(null);
        setFile(null);
        if (fileRef.current) fileRef.current.value = "";
        router.refresh();
      }
    } catch (e) {
      r.setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  function downloadTemplate() {
    const headers = [
      "name",
      "sku",
      "barcode",
      "category",
      "brand",
      "unit",
      "mrp",
      "selling_price",
      "member_price",
      "cost_price",
      "gst_percent",
      "hsn_code",
      "opening_stock",
      "reorder_level",
      "show_in_member_app",
      "is_free_with_plan",
      "status",
      "description",
      "key_info",
      "food_type",
    ];
    const example = [
      "Whey Protein 1kg",
      "WP-001",
      "8901234567890",
      "Supplements",
      "Optimum Nutrition",
      "pcs",
      "2499",
      "2199",
      "1999",
      "1650",
      "18",
      "21061000",
      "10",
      "3",
      "yes",
      "no",
      "active",
      "24g protein per serving",
      "Chocolate flavour",
      "na",
    ];
    const csv = [headers, example]
      .map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "products-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function close() {
    setOpen(false);
    setFile(null);
    setPreview(null);
    setResult(null);
    r.setError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  const errors = (preview ?? result)?.errors ?? [];

  return (
    <>
      <a href={exportUrl("csv")} className="os-btn os-btn-secondary os-btn-sm" title="Export filtered products as CSV">
        <Download className="h-3.5 w-3.5" /> CSV
      </a>
      <a href={exportUrl("xlsx")} className="os-btn os-btn-secondary os-btn-sm" title="Export filtered products as Excel">
        <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
      </a>
      <Btn variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Upload className="h-3.5 w-3.5" /> Import
      </Btn>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 pt-12" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl rounded-2xl border border-os-line bg-os-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-os-line px-4 py-3">
              <div>
                <h3 className="text-[14px] font-semibold text-os-text">Import products (CSV / XLSX)</h3>
                <p className="text-[11px] text-os-muted">
                  Columns: name*, sku, barcode, category, brand, unit, mrp*, selling_price, member_price, cost_price, gst_percent,
                  hsn_code, opening_stock, reorder_level, show_in_member_app, is_free_with_plan, status, description, key_info, food_type.
                  The product is updated when the SKU matches, otherwise a new one is created. On update only the columns present
                  in your file are changed. New products are visible in the member app unless show_in_member_app is no.
                </p>
              </div>
              <button type="button" onClick={close} className="rounded-lg p-1.5 text-os-muted hover:bg-os-raised" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <Banner error={r.error} />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setPreview(null);
                    setResult(null);
                  }}
                  className="text-[12px] text-os-secondary file:mr-2 file:rounded-lg file:border file:border-os-line file:bg-os-raised file:px-3 file:py-1.5 file:text-[12px] file:text-os-text"
                />
                <Btn variant="secondary" size="sm" disabled={busy || !file} onClick={() => void runImport(true)}>
                  {busy ? "Checking…" : "Preview (dry run)"}
                </Btn>
                <Btn variant="ghost" size="sm" disabled={busy} onClick={downloadTemplate} title="Download a CSV template with all supported columns">
                  Template CSV
                </Btn>
                <Btn variant="primary" size="sm" disabled={busy || !preview || (preview.valid ?? 0) === 0} onClick={() => void runImport(false)}>
                  {busy ? "Importing…" : `Import ${preview?.valid ?? 0} valid row(s)`}
                </Btn>
              </div>

              {preview && (
                <div className="rounded-xl border border-os-line bg-os-raised/40 p-3 text-[12px]">
                  <p className="font-semibold text-os-text">
                    Dry run: {preview.total} row(s) — {preview.valid} valid, {preview.errors?.length ?? 0} error(s)
                  </p>
                  {preview.preview && preview.preview.length > 0 && (
                    <ul className="mt-1.5 space-y-0.5 text-[11px] text-os-secondary">
                      {preview.preview.map((p) => (
                        <li key={p.row}>Row {p.row}: {p.name} {p.sku ? `(SKU ${p.sku})` : "(no SKU — new product)"}</li>
                      ))}
                      {(preview.valid ?? 0) > preview.preview.length && <li>… and {preview.valid! - preview.preview.length} more rows</li>}
                    </ul>
                  )}
                </div>
              )}

              {result && (
                <div className="rounded-xl border border-os-success/30 bg-os-success-soft p-3 text-[12px] text-os-success">
                  Import complete: {result.created ?? 0} created, {result.updated ?? 0} updated, {result.errors?.length ?? 0} error(s).
                </div>
              )}

              {errors.length > 0 && (
                <div className="max-h-52 overflow-y-auto rounded-xl border border-os-danger/30 bg-os-danger-soft p-3 text-[11px] text-os-danger">
                  <p className="mb-1 font-semibold">Errors ({errors.length})</p>
                  <ul className="space-y-0.5">
                    {errors.slice(0, 100).map((e, i) => (
                      <li key={i}>Row {e.row} [{e.field}]: {e.message}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-os-line px-4 py-3">
              <Btn variant="secondary" size="sm" onClick={close}>Close</Btn>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
