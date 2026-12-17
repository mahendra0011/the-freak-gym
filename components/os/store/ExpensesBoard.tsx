"use client";

import { useRef, useState } from "react";
import { Paperclip, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { createStoreExpenseAction, deleteStoreExpenseAction, updateStoreExpenseAction } from "@/app/actions/store";
import type { StoreExpenseRow, StoreExpenseMode } from "@/lib/os/store/expenses";
import { formatINR } from "@/lib/os/format";
import { Banner, Btn, Field, Modal, SectionCard, inputCls, money2, num, selectCls, todayInput, useRunner } from "./kit";

const MODES: StoreExpenseMode[] = ["cash", "upi", "card", "netbanking", "cheque", "online"];

export default function ExpensesBoard({
  expenses,
  categories,
  monthLabel,
}: {
  expenses: StoreExpenseRow[];
  categories: { value: string; label: string }[];
  monthLabel: string;
}) {
  const r = useRunner();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState({ category: categories[0]?.value ?? "other", amount: "", date: todayInput(), mode: "cash" as StoreExpenseMode, vendor: "", receiptUrl: "", notes: "" });
  const [uploading, setUploading] = useState(false);
  const receiptRef = useRef<HTMLInputElement | null>(null);

  async function uploadReceipt(file: File) {
    setUploading(true);
    r.setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result ?? ""));
        fr.onerror = () => reject(new Error("File read nahi hui"));
        fr.readAsDataURL(file);
      });
      const res = await fetch("/api/v1/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, kind: "expense-receipt", folder: "freak-gym/store/expenses" }),
      });
      const payload = (await res.json()) as { url?: string; message?: string };
      if (!res.ok || !payload.url) throw new Error(payload.message || "Upload failed");
      setF((p) => ({ ...p, receiptUrl: payload.url as string }));
    } catch (e) {
      r.setError(e instanceof Error ? e.message : "Receipt upload failed");
    } finally {
      setUploading(false);
    }
  }

  function openNew() {
    setEditId(null);
    setF({ category: categories[0]?.value ?? "other", amount: "", date: todayInput(), mode: "cash", vendor: "", receiptUrl: "", notes: "" });
    r.setError(null);
    setOpen(true);
  }

  function openEdit(row: StoreExpenseRow) {
    setEditId(row.id);
    setF({
      category: row.category,
      amount: String(row.amount),
      date: row.date,
      mode: row.mode as StoreExpenseMode,
      vendor: row.vendor ?? "",
      receiptUrl: row.receiptUrl ?? "",
      notes: row.notes ?? "",
    });
    r.setError(null);
    setOpen(true);
  }

  async function save() {
    const amount = num(f.amount, 0);
    if (!(amount > 0)) return r.setError("Amount 0 se zyada hona chahiye");
    const payload = {
      category: f.category,
      amount,
      date: f.date || undefined,
      mode: f.mode,
      vendor: f.vendor.trim() || null,
      receiptUrl: f.receiptUrl.trim() || null,
      notes: f.notes.trim() || null,
    };
    const res = await r.run(
      () => (editId ? updateStoreExpenseAction(editId, payload) : createStoreExpenseAction(payload)),
      { success: editId ? "Expense update ho gaya" : "Expense save ho gaya" }
    );
    if (res) {
      setOpen(false);
      setEditId(null);
      setF({ category: categories[0]?.value ?? "other", amount: "", date: todayInput(), mode: "cash", vendor: "", receiptUrl: "", notes: "" });
    }
  }

  async function remove(row: StoreExpenseRow) {
    if (!confirm(`Expense "${row.category}" (${money2(row.amount)}) delete karna hai?`)) return;
    await r.run(() => deleteStoreExpenseAction(row.id), { success: "Expense delete ho gaya" });
  }

  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />
      <div className="flex justify-end">
        <Btn variant="primary" size="md" onClick={openNew}>
          <Plus className="h-4 w-4" /> Add store expense
        </Btn>
      </div>

      <SectionCard title={`Store expenses — ${monthLabel}`} desc="Sirf store ke expenses yahan dikhte hain; gym ke expenses gym Expenses page par alag rehte hain.">
        {expenses.length === 0 ? (
          <p className="px-4 py-10 text-center text-[12.5px] text-os-muted">Is month mein koi store expense nahi. Packaging, rent share, electricity, salary etc. add karo.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                  <th className="px-4 py-2 font-semibold">Date</th>
                  <th className="px-4 py-2 font-semibold">Category</th>
                  <th className="px-4 py-2 font-semibold">Vendor</th>
                  <th className="px-4 py-2 font-semibold">Mode</th>
                  <th className="px-4 py-2 font-semibold">Notes</th>
                  <th className="px-4 py-2 text-right font-semibold">Amount</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-os-line/70">
                {expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-os-raised/50">
                    <td className="px-4 py-2.5 text-[11.5px] whitespace-nowrap text-os-secondary tabular-nums">{e.date}</td>
                    <td className="px-4 py-2.5 font-medium text-os-text capitalize">{e.category}</td>
                    <td className="px-4 py-2.5 text-os-secondary">{e.vendor ?? "—"}</td>
                    <td className="px-4 py-2.5 text-[11px] text-os-secondary uppercase">{e.mode}</td>
                    <td className="max-w-[220px] truncate px-4 py-2.5 text-[11px] text-os-muted">{e.notes ?? "—"}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-os-text">{money2(e.amount)}</td>
                    <td className="px-4 py-2.5 text-right">
                      {e.receiptUrl && (
                        <a href={e.receiptUrl} target="_blank" rel="noreferrer" title="Bill photo" className="inline-flex rounded-md p-1.5 text-os-accent hover:bg-os-raised">
                          <Paperclip className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <Btn variant="ghost" title="Edit" onClick={() => openEdit(e)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Btn>
                      <Btn variant="ghost" title="Delete" onClick={() => void remove(e)}>
                        <Trash2 className="h-3.5 w-3.5 text-os-danger" />
                      </Btn>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-os-line">
                  <td colSpan={5} className="px-4 py-2 text-right text-[11px] font-semibold tracking-wide text-os-muted uppercase">Total ({expenses.length})</td>
                  <td className="px-4 py-2 text-right font-bold tabular-nums text-os-text">{formatINR(expenses.reduce((s, e) => s + e.amount, 0))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </SectionCard>

      <Modal
        open={open}
        title={editId ? "Edit store expense" : "Add store expense"}
        onClose={() => setOpen(false)}
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn variant="primary" size="md" disabled={r.busy} onClick={() => void save()}>{r.busy ? "Saving…" : "Save expense"}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category">
              <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={selectCls}>
                {categories.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Amount (₹) *">
              <input value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} inputMode="decimal" className={inputCls} autoFocus />
            </Field>
            <Field label="Date">
              <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Payment mode">
              <select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as StoreExpenseMode })} className={selectCls}>
                {MODES.map((m) => (
                  <option key={m} value={m}>{m === "upi" ? "UPI" : m === "netbanking" ? "Netbanking" : m[0].toUpperCase() + m.slice(1)}</option>
                ))}
              </select>
            </Field>
            <Field label="Vendor / paid to">
              <input value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Notes">
              <input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Bill photo / receipt" className="sm:col-span-2" hint="Optional — image upload karo ya URL daalo">
              <div className="flex items-center gap-2">
                <input value={f.receiptUrl} onChange={(e) => setF({ ...f, receiptUrl: e.target.value })} placeholder="https://… ya upload" className={inputCls} />
                <Btn variant="secondary" size="md" disabled={uploading} onClick={() => receiptRef.current?.click()}>
                  <Upload className="h-4 w-4" /> {uploading ? "Uploading…" : "Upload"}
                </Btn>
                <input
                  ref={receiptRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadReceipt(file);
                    e.target.value = "";
                  }}
                />
              </div>
              {f.receiptUrl && (
                <a href={f.receiptUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-os-accent hover:underline">
                  <Paperclip className="h-3 w-3" /> Receipt dekho
                </a>
              )}
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
